/**
 * convertSwingTypeBuilders.ts — PURE row-update construction for the
 * type-mismatch repair ("re-analyze as other type").
 *
 * INVARIANT: A row represents the RECORDING; analysis_version is the
 * currently accepted analysis of it. A conversion re-runs the clip through
 * the CORRECT pipeline and rewrites the row in place — same id, same video,
 * same motion_frames — so every swingId-keyed linkage (video outbox, delete,
 * history routing) survives untouched.
 *
 * Kept separate from the orchestrators (convertSwingType.ts) so the tsx test
 * runner can import these builders without pulling supabase / native putting
 * wrappers / AsyncStorage into node.
 *
 * swing_debug rewrite policy (owner A1): start from the row's EXISTING
 * swing_debug and remove only the KNOWN analysis-class and label-class keys,
 * then lay the fresh analysis on top. Unknown keys are PRESERVED — never
 * silently deleted. Capture-provenance keys (handedness, grip_*, fps_*,
 * extraction_*, stop_origin, captured_at_iso, session_*, age_tier, ...)
 * survive by construction because they are not in any discard list.
 */

import type { Database, Json } from '@/lib/database.types';
import type { AnalysisResult } from '@/packages/domain/swing/analysisPipeline';
import type { PuttingPipelineOutput } from '@/lib/puttingPipeline';
import {
  buildPuttRow,
  PUTT_ANALYSIS_VERSION,
} from '@/packages/domain/putting/buildPuttRow';
import { computePuttingTempo } from '@/packages/domain/putting/computePuttingTempo';
import { tempoBandScore } from '@/packages/domain/putting/tempoBandScore';
import type { PuttingTempoResult } from '@/packages/domain/putting/types';
import {
  calcPoseSuccessRate,
  extractPhaseSource,
} from '@/packages/domain/swing/swingRowBuilders';
import {
  regradeFromOperatorPhases,
  type OperatorRegradeResult,
} from '@/packages/domain/swing/operatorRegrade';
import type { PoseFrame } from '@/packages/pose/PoseTypes';

type SwingUpdate = Database['public']['Tables']['swings']['Update'];

export const FULL_SWING_ANALYSIS_VERSION = 'v2';

/**
 * Every top-level swing_debug key the FULL-SWING pipeline writes
 * (analysisPipeline.ts:806-831 explicit block + the frameDebug spread's
 * FrameSelectionDebug keys). Discarded when the accepted analysis stops
 * being a full-swing one; replaced wholesale by the fresh run otherwise.
 */
export const FULL_SWING_ANALYSIS_DEBUG_KEYS = [
  'frame_selection_method',
  'fallback_gate',
  'address_frame_range',
  'impact_frame_index',
  'backswing_peak_frame_index',
  'camera_angle',
  'camera_angle_avg_spread',
  'camera_angle_shoulder_spread',
  'camera_angle_hip_spread',
  'scoring_breakdown',
  'confidence_overall',
  'confidence_tier',
  'confidence_components',
  'foreshortening',
  'tilt_correction',
  'angle_gating',
  'visibility_weighting',
  'implausible_frame_filter',
  'z_trace',
  'keypoint_veto',
  'keypoint_identity',
  'phase_rules',
  'camera_angle_pre',
  'lead_wrist_hinge',
  'synthetic_clubhead_path',
  'face_to_path',
  'watch_imu_present',
] as const;

/** The putting pipeline's swing_debug surface (buildPuttRow.ts:98). */
export const PUTT_ANALYSIS_DEBUG_KEYS = ['putting'] as const;

/**
 * Both label keys stay in every discard list — but they are no longer LOST:
 * the carry helpers below read the SOURCE key from existingDebug before
 * preserveDebug strips it, transform it into the TARGET type's label shape,
 * and the builders write the target key explicitly. (Owner decision REVERSED
 * 2026-08-03: human stamps describe the VIDEO's moments, not the pipeline
 * that analyzed it — they carry across conversion. Keeping the keys in the
 * discard lists is what makes "source key removed" and round-trip
 * no-stale-keys hold.)
 */
export const LABEL_DEBUG_KEYS = ['operator_labels', 'putting_operator_labels'] as const;

// ---------------------------------------------------------------------------
// Label carry-through (pure helpers)
// ---------------------------------------------------------------------------

/** The three phase moments both label models share, name-for-name. */
const CARRY_KEYS = ['takeaway', 'top', 'impact'] as const;
type CarryKey = (typeof CARRY_KEYS)[number];

const finiteNum = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Schema-guarded object read — null unless a plain object. */
function asRecord(v: unknown): Record<string, unknown> | null {
  return v != null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

/** Original authorship facts preserved verbatim when present — never invented. */
function carryProvenance(blob: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const appVersion = blob.app_version;
  if (typeof appVersion === 'string') out.app_version = appVersion;
  const labeledAt = finiteNum(blob.labeled_at_ms);
  if (labeledAt != null) out.labeled_at_ms = labeledAt;
  return out;
}

export type CarriedPuttCorrections = {
  effectiveFrames: { takeaway: number | null; top: number | null; impact: number | null };
  tempo: PuttingTempoResult | null;
  score: number | null;
};

/**
 * Swing → putt carry. Reads swing_debug.operator_labels (stamped-only
 * `phases`); returns null when there is nothing to carry. Same video, same
 * frame-index space — TA/TOP/IMP map name-for-name into the putt blob's
 * `labels`; a stamped follow_through has no putt-model slot and is stored as
 * the SIBLING key `carried_finish` (readers provably ignore it; the
 * corrections gate in usePuttSource keeps meaning "putt-model stamps exist";
 * a future through-stroke metric can read it). `detected`/`deltas` are
 * rebuilt FRESH from the conversion's own pipeline run.
 *
 * `corrections` mirrors the putt save's Manual recompute
 * (computePuttingTempo + tempoBandScore over carried-else-detected) and is
 * null when the labels map is empty (FIN-only carry): columns must hold
 * Manual values IFF the labels map is non-empty — that is exactly the gate
 * usePuttSource uses to read columns as Yours.
 */
export function computeCarriedPuttLabels(args: {
  existingDebug: Record<string, unknown> | null;
  detectors: PuttingPipelineOutput['detectors'];
  stepMs: number;
}): {
  payload: Record<string, unknown>;
  corrections: CarriedPuttCorrections | null;
  /** Typed mirrors of the payload's labels/carried_finish (P-106 store
   * seeding — present even when corrections is null, e.g. FIN-only). */
  carriedLabels: Partial<Record<CarryKey, number>>;
  carriedFinish: number | null;
} | null {
  const { existingDebug, detectors, stepMs } = args;
  const blob = asRecord(existingDebug?.operator_labels);
  if (!blob) return null;
  const stamped = asRecord(blob.phases);
  if (!stamped) return null;

  const labels: Partial<Record<CarryKey, number>> = {};
  for (const k of CARRY_KEYS) {
    const v = finiteNum(stamped[k]);
    if (v != null) labels[k] = v;
  }
  const carriedFinish = finiteNum(stamped.follow_through);
  const labelKeys = Object.keys(labels) as CarryKey[];
  if (labelKeys.length === 0 && carriedFinish == null) return null;

  const detected = {
    takeaway: detectors.takeawayFrame ?? null,
    top: detectors.topFrame ?? null,
    impact: detectors.impactFrame ?? null,
  };
  const deltas: Partial<Record<CarryKey, number | null>> = {};
  for (const k of labelKeys) {
    deltas[k] = detected[k] != null ? (labels[k] as number) - (detected[k] as number) : null;
  }

  const payload: Record<string, unknown> = {
    schema: 1,
    labels,
    detected,
    deltas,
    step_ms: stepMs,
    ...carryProvenance(blob),
    ...(carriedFinish != null ? { carried_finish: carriedFinish } : {}),
  };

  let corrections: CarriedPuttCorrections | null = null;
  if (labelKeys.length > 0) {
    const effectiveFrames = {
      takeaway: labels.takeaway ?? detected.takeaway,
      top: labels.top ?? detected.top,
      impact: labels.impact ?? detected.impact,
    };
    const tempo = computePuttingTempo(
      effectiveFrames.takeaway,
      effectiveFrames.top,
      effectiveFrames.impact,
      stepMs,
    );
    corrections = { effectiveFrames, tempo, score: tempoBandScore(tempo?.ratio ?? null) };
  }

  return { payload, corrections, carriedLabels: labels, carriedFinish };
}

/** The full-swing phase model's 5 keys — the detected snapshot must always
 * carry all of them (nulls included): the history Auto-fallback in
 * useFullSwingRegrade depends on the 5-key shape. */
const SWING_PHASE_KEYS = ['takeaway', 'top', 'downswing', 'impact', 'follow_through'] as const;

/**
 * Putt → swing carry. Reads swing_debug.putting_operator_labels (`labels`
 * TA/TOP/IMP); `carried_finish` — a swing-mode finish stamp parked through a
 * prior swing→putt conversion — is RESTORED into phases.follow_through
 * (owner decision: round trips reproduce the pre-conversion save state;
 * natively-labeled putts simply have no finish to carry). Returns null when
 * nothing carries. `detected` is the FRESH 5-key snapshot from the new
 * analysis; `step_ms` is timestamp-derived from the row's frames (fps varies
 * across eras — writer parity with the label save), null when underivable.
 * `regrade` supplies the columns-are-Yours values (P-101 convention).
 */
export function computeCarriedSwingLabels(args: {
  existingDebug: Record<string, unknown> | null;
  analysis: AnalysisResult;
  frames: PoseFrame[];
}): { payload: Record<string, unknown>; regrade: OperatorRegradeResult } | null {
  const { existingDebug, analysis, frames } = args;
  const blob = asRecord(existingDebug?.putting_operator_labels);
  if (!blob) return null;
  const stamped = asRecord(blob.labels);

  const phases: Partial<Record<(typeof SWING_PHASE_KEYS)[number], number>> = {};
  if (stamped) {
    for (const k of CARRY_KEYS) {
      const v = finiteNum(stamped[k]);
      if (v != null) phases[k] = v;
    }
  }
  const carriedFinish = finiteNum(blob.carried_finish);
  if (carriedFinish != null) phases.follow_through = carriedFinish;
  if (Object.keys(phases).length === 0) return null;

  const detected: Record<string, number | null> = {};
  for (const key of SWING_PHASE_KEYS) {
    const p = analysis.phases?.find((x) => x.phase === key);
    detected[key] = p?.index ?? null;
  }

  const stepMs =
    frames.length > 1
      ? (frames[frames.length - 1].timestampMs - frames[0].timestampMs) / (frames.length - 1)
      : null;

  const payload: Record<string, unknown> = {
    schema: 1,
    phases,
    detected,
    step_ms: stepMs,
    ...carryProvenance(blob),
  };

  const regrade = regradeFromOperatorPhases({
    detectedPhases: analysis.phases,
    operatorFrames: phases,
    frames,
    stepMs,
  });

  return { payload, regrade };
}

/** Prior row values folded into the provenance key. */
export type ConversionPriorRow = {
  score: number | null;
  tempo_ratio: number | null;
  backswing_ms: number | null;
  downswing_ms: number | null;
  honey_boom: boolean | null;
};

function buildTypeConversion(
  from: string,
  prior: ConversionPriorRow,
  nowMs: number,
): Record<string, unknown> {
  return {
    schema: 1,
    from,
    converted_at_ms: nowMs,
    prior: {
      score: prior.score,
      tempo_ratio: prior.tempo_ratio,
      backswing_ms: prior.backswing_ms,
      downswing_ms: prior.downswing_ms,
      honey_boom: prior.honey_boom,
    },
  };
}

/** Copy of `existing` minus the discard classes — unknown keys PRESERVED. */
function preserveDebug(
  existing: Record<string, unknown> | null,
  discard: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (existing) {
    for (const [k, v] of Object.entries(existing)) {
      if (!discard.includes(k)) out[k] = v;
    }
  }
  return out;
}

/**
 * Full-swing row → putt row. ONE atomic update payload (owner A8): version
 * flip + shared tempo/score columns + swing-analysis columns nulled +
 * rebuilt swing_debug, together — never sequential partial updates.
 *
 * Column policy: NULL only the full-swing ANALYSIS outputs (the columns
 * reconstructAnalysisFromRecord reads back). Capture facts describing the
 * recording (gravity_vector, watch_imu, pose_success_rate, coach_name,
 * fps_actual, duration_ms, frame_count, motion_frames, video linkage) are
 * NOT in the payload and therefore survive untouched.
 */
export function buildPuttConversionUpdate(args: {
  pipeline: PuttingPipelineOutput;
  existingDebug: Record<string, unknown> | null;
  prior: ConversionPriorRow;
  nowMs: number;
  /** The conversion's sampling grid — also the carried payload's step_ms and
   * the merged-column recompute grid (one value, one grid). */
  stepMs: number;
}): SwingUpdate {
  const { pipeline, existingDebug, prior, nowMs, stepMs } = args;

  // Reuse buildPuttRow for byte-parity with the capture-path putt row: the
  // putting debug object and the shared tempo/score column mapping come from
  // the exact same code. Frames/duration/classification args only feed
  // columns we discard below (motion_frames/frame_count/duration/validity —
  // all already correct on the row from the original capture).
  const puttRow = buildPuttRow({
    playerProfileId: null,
    appVersion: null,
    classification: null,
    frames: [],
    durationMs: 0,
    fpsActual: null,
    detectors: pipeline.detectors,
    score: pipeline.score,
    smoothed: pipeline.smoothed,
    shaftLenPx: pipeline.shaftLenPx,
    analysisWidth: pipeline.analysisWidth,
    barCalibration: pipeline.barCalibration,
    timings: pipeline.timings,
  });
  const puttingDebug = (puttRow.swing_debug as Record<string, unknown>).putting;

  const preserved = preserveDebug(existingDebug, [
    ...FULL_SWING_ANALYSIS_DEBUG_KEYS,
    ...LABEL_DEBUG_KEYS,
    ...PUTT_ANALYSIS_DEBUG_KEYS, // defensive: repeated conversions never stack
  ]);

  // Label carry (owner reversal): stamped swing labels transform into the
  // putt label shape. Columns switch to the merged Manual recompute ONLY when
  // the labels map is non-empty — usePuttSource reads columns as Yours
  // exactly when that map has keys (FIN-only carry leaves columns detected).
  const carry = computeCarriedPuttLabels({
    existingDebug,
    detectors: pipeline.detectors,
    stepMs,
  });
  const manual = carry?.corrections ?? null;

  return {
    analysis_version: PUTT_ANALYSIS_VERSION,
    score: manual ? manual.score : puttRow.score,
    tempo_ratio: manual ? (manual.tempo?.ratio ?? null) : puttRow.tempo_ratio,
    backswing_ms: manual
      ? manual.tempo != null
        ? Math.round(manual.tempo.backswingMs)
        : null
      : puttRow.backswing_ms,
    downswing_ms: manual
      ? manual.tempo != null
        ? Math.round(manual.tempo.downswingMs)
        : null
      : puttRow.downswing_ms,
    // Full-swing analysis outputs — no longer the accepted analysis.
    honey_boom: null,
    camera_angle_valid: null,
    angles: null,
    tempo: null,
    phases: null,
    trail_points: null,
    metric_confidences: null,
    category_scores: null,
    phase_source: null,
    swing_debug: {
      ...preserved,
      putting: puttingDebug,
      ...(carry ? { putting_operator_labels: carry.payload } : {}),
      type_conversion: {
        ...buildTypeConversion(FULL_SWING_ANALYSIS_VERSION, prior, nowMs),
        // Absent (never false) when nothing carried — no-labels byte-identity.
        ...(carry ? { labels_carried: true } : {}),
      },
    } as Json,
  };
}

/**
 * Putt row → full-swing row. Same atomicity rule (A8). Column mapping
 * mirrors persistSwing's buildSwingRow analysis-derived subset
 * (persistSwing.ts:156-170) exactly, including the truthy-ms rounding.
 */
export function buildSwingConversionUpdate(args: {
  analysis: AnalysisResult;
  frames: PoseFrame[];
  isLeftHanded: boolean;
  existingDebug: Record<string, unknown> | null;
  prior: ConversionPriorRow;
  nowMs: number;
}): SwingUpdate {
  const { analysis, frames, isLeftHanded, existingDebug, prior, nowMs } = args;

  const preserved = preserveDebug(existingDebug, [
    ...PUTT_ANALYSIS_DEBUG_KEYS,
    ...LABEL_DEBUG_KEYS,
    ...FULL_SWING_ANALYSIS_DEBUG_KEYS, // defensive: repeated conversions never stack
  ]);

  // Label carry (owner reversal): putt labels (+ restored carried_finish)
  // transform into the swing label shape. When carried, the five scalar
  // columns hold the regrade (Yours) values — P-101 convention, matching the
  // label save; phases/tempo/angles/phase_source columns stay Auto (the
  // history Auto reconstruction depends on the phases column staying
  // detection).
  const carry = computeCarriedSwingLabels({ existingDebug, analysis, frames });
  const regrade = carry?.regrade ?? null;

  return {
    analysis_version: FULL_SWING_ANALYSIS_VERSION,
    score: regrade ? regrade.score : analysis.score,
    honey_boom: regrade ? regrade.honeyBoom : analysis.honeyBoom,
    camera_angle_valid: analysis.cameraAngleValid,
    angles: (analysis.angles ?? null) as Json,
    tempo: (analysis.tempo ?? null) as Json,
    phases: (analysis.phases ?? null) as Json,
    trail_points: (analysis.trail ?? null) as Json,
    metric_confidences: (analysis.metricConfidences ?? null) as Json,
    category_scores: analysis.aggregate
      ? (Object.fromEntries(
          Object.entries(analysis.aggregate.categories).map(([k, v]) => [k, v?.score ?? null]),
        ) as Json)
      : null,
    backswing_ms: regrade
      ? regrade.tempo != null
        ? Math.round(regrade.tempo.backswingMs)
        : null
      : analysis.tempo?.backswingMs
        ? Math.round(analysis.tempo.backswingMs)
        : null,
    downswing_ms: regrade
      ? regrade.tempo != null
        ? Math.round(regrade.tempo.downswingMs)
        : null
      : analysis.tempo?.downswingMs
        ? Math.round(analysis.tempo.downswingMs)
        : null,
    tempo_ratio: regrade ? (regrade.tempo?.tempoRatio ?? null) : (analysis.tempo?.tempoRatio ?? null),
    pose_success_rate: calcPoseSuccessRate(frames),
    phase_source: extractPhaseSource(analysis.phases),
    swing_debug: {
      ...preserved,
      ...(analysis.swing_debug ?? {}),
      ...(carry ? { operator_labels: carry.payload } : {}),
      handedness: isLeftHanded ? 'left' : 'right',
      type_conversion: {
        ...buildTypeConversion(PUTT_ANALYSIS_VERSION, prior, nowMs),
        // Absent (never false) when nothing carried — no-labels byte-identity.
        ...(carry ? { labels_carried: true } : {}),
      },
    } as unknown as Json,
  };
}
