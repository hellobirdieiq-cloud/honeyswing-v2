/**
 * convertSwingType.test.ts — type-conversion builder + label carry-through +
 * headline-fidelity pins.
 *
 * Imports ONLY the pure builders module + pure domain — no supabase, no
 * native putting wrappers, no AsyncStorage (they live in convertSwingType.ts,
 * deliberately not imported here).
 *
 * Fixture split: SWING_ROW_DEBUG (labels-free) pins the no-carry
 * byte-identity contract; SWING_ROW_DEBUG_LABELED pins the carry contract
 * (owner reversal 2026-08-03: stamps describe the video, they carry).
 */

import {
  buildPuttConversionUpdate,
  buildSwingConversionUpdate,
  computeCarriedPuttLabels,
  FULL_SWING_ANALYSIS_DEBUG_KEYS,
  type ConversionPriorRow,
} from './convertSwingTypeBuilders';
import type { PuttingPipelineOutput } from './puttingPipeline';
import { computePuttingTempo } from '@/packages/domain/putting/computePuttingTempo';
import { tempoBandScore } from '@/packages/domain/putting/tempoBandScore';
import { regradeFromOperatorPhases } from '@/packages/domain/swing/operatorRegrade';
import {
  analyzePoseSequence,
  type AnalysisResult,
} from '@/packages/domain/swing/analysisPipeline';
import {
  createEmptyJoints,
  type PoseFrame,
  type PoseSequence,
} from '@/packages/pose/PoseTypes';
import type { GravityReading } from '@/packages/domain/swing/tiltCorrection';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string): void {
  if (condition) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const PRIOR_SWING: ConversionPriorRow = {
  score: 100,
  tempo_ratio: 3.1,
  backswing_ms: 620,
  downswing_ms: 200,
  honey_boom: true,
};

const PRIOR_PUTT: ConversionPriorRow = {
  score: 90,
  tempo_ratio: 1.88,
  backswing_ms: 560,
  downswing_ms: 298,
  honey_boom: null,
};

// A LABELS-FREE full-swing row's swing_debug as the conversion would find it:
// analysis keys (discard), capture provenance + one key no discard list knows
// about (both MUST survive — owner A1 preserve-unknown). The labels-free
// variant pins the no-carry byte-identity contract.
const SWING_ROW_DEBUG: Record<string, unknown> = {
  scoring_breakdown: [{ metric: 'tempo', score: 100 }],
  phase_rules: { faceOn: true },
  camera_angle: 'faceOn',
  keypoint_identity: { swaps: 2 },
  handedness: 'right',
  stop_origin: 'window_timer',
  age_tier: 'youth',
  captured_at_iso: '2026-07-20T10:00:00Z',
  fps_estimate: 118.4,
  some_future_key: 'keep-me', // unknown class → PRESERVE
};

// The capture-parity grid both conversion callers use for current-era rows.
const STEP_MS = 2 * (1000 / 240);

// With-labels variant: full stamp set incl. follow_through (no putt slot →
// carried_finish). top:110 chosen so the merged recompute DIFFERS from the
// detected pipeline values (ratio 2.33/score 75 vs 1.42/70) — non-vacuous.
const SWING_ROW_DEBUG_LABELED: Record<string, unknown> = {
  ...SWING_ROW_DEBUG,
  operator_labels: {
    schema: 1,
    phases: { takeaway: 40, top: 110, impact: 140, follow_through: 200 },
    detected: { takeaway: 59, top: 177, downswing: 190, impact: 216, follow_through: 255 },
    step_ms: 8.333333333333334,
    app_version: '1.10.4',
    labeled_at_ms: 1_785_000_000_000,
  },
};

const FAKE_PUTT_PIPELINE = {
  detectors: {
    takeawayFrame: 77,
    topFrame: 121,
    impactFrame: 152,
    tempo: { ratio: 1.42, backswingMs: 560.4, downswingMs: 394.6 },
    intermediates: { warnings: [] },
  },
  score: 70,
  smoothed: null,
  shaftLenPx: 194,
  analysisWidth: 720,
  barCalibration: null,
  timings: { track_ms: 1234 },
} as unknown as PuttingPipelineOutput;

const FAKE_SWING_ANALYSIS = {
  score: 100,
  honeyBoom: false,
  cameraAngleValid: true,
  angles: { spineAngle: 32 },
  tempo: { tempoRatio: 3.0, backswingMs: 600.2, downswingMs: 199.9 },
  // Full 5-phase set: calculateTempo returns null unless every phase exists
  // (tempoAnalysis.ts:61-69) — a 2-phase analysis would silently withhold the
  // regrade tempo in the labeled round trip (operators never stamp downswing;
  // it must come from detection).
  phases: [
    { phase: 'takeaway', index: 10, timestampMs: 200, source: 'heuristic' },
    { phase: 'top', index: 55, timestampMs: 1100, source: 'heuristic' },
    { phase: 'downswing', index: 70, timestampMs: 1400, source: 'heuristic' },
    { phase: 'impact', index: 90, timestampMs: 1800, source: 'heuristic' },
    { phase: 'follow_through', index: 120, timestampMs: 2400, source: 'heuristic' },
  ],
  trail: [],
  metricConfidences: undefined,
  aggregate: undefined,
  swing_debug: {
    frame_selection_method: 'phase_windowed',
    scoring_breakdown: [{ metric: 'tempo', score: 100 }],
    camera_angle: 'faceOn',
  },
} as unknown as AnalysisResult;

const NOW = 1_800_000_000_000;

function debugOf(update: { swing_debug?: unknown }): Record<string, unknown> {
  return update.swing_debug as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// 1. Swing → putt direction
// ---------------------------------------------------------------------------

console.log('\n=== buildPuttConversionUpdate (swing → putt) ===');

const puttUpdate = buildPuttConversionUpdate({
  pipeline: FAKE_PUTT_PIPELINE,
  existingDebug: SWING_ROW_DEBUG,
  prior: PRIOR_SWING,
  nowMs: NOW,
  stepMs: STEP_MS,
});

assert(puttUpdate.analysis_version === 'putt-v1', 'version flips to putt-v1');
assert(puttUpdate.score === 70, 'score = putt band score');
assert(puttUpdate.tempo_ratio === 1.42, 'tempo_ratio = putt ratio');
assert(puttUpdate.backswing_ms === 560, 'backswing_ms rounded (buildPuttRow parity)');
assert(puttUpdate.downswing_ms === 395, 'downswing_ms rounded (buildPuttRow parity)');

// Full-swing ANALYSIS output columns → null, every one reconstructAnalysis reads.
for (const col of [
  'honey_boom',
  'camera_angle_valid',
  'angles',
  'tempo',
  'phases',
  'trail_points',
  'metric_confidences',
  'category_scores',
  'phase_source',
] as const) {
  assert(puttUpdate[col] === null, `swing analysis column nulled: ${col}`);
}

// Capture facts are NOT in the payload (untouched by the atomic update).
for (const col of ['gravity_vector', 'watch_imu', 'coach_name', 'motion_frames', 'fps_actual']) {
  assert(!(col in puttUpdate), `capture fact not touched: ${col}`);
}

const pd = debugOf(puttUpdate);
assert(typeof pd.putting === 'object' && pd.putting != null, 'swing_debug.putting written');
assert(
  (pd.putting as Record<string, unknown>).takeaway_frame === 77 &&
    (pd.putting as Record<string, unknown>).score === 70,
  'putting debug carries detector frames + score (buildPuttRow shape)',
);
assert(pd.operator_labels === undefined, 'no swing label key on a labels-free row');
assert(pd.putting_operator_labels === undefined, 'NO-CARRY byte-identity: no putt label key invented');
assert(
  (pd.type_conversion as Record<string, unknown>).labels_carried === undefined,
  'NO-CARRY byte-identity: labels_carried absent (never false)',
);
for (const k of FULL_SWING_ANALYSIS_DEBUG_KEYS) {
  if (k in SWING_ROW_DEBUG) {
    assert(!(k in pd), `full-swing analysis debug key dropped: ${k}`);
  }
}
assert(pd.handedness === 'right', 'capture provenance preserved: handedness');
assert(pd.stop_origin === 'window_timer', 'capture provenance preserved: stop_origin');
assert(pd.captured_at_iso === '2026-07-20T10:00:00Z', 'capture provenance preserved: captured_at_iso');
assert(pd.some_future_key === 'keep-me', 'UNKNOWN key preserved (A1: never silently delete)');
const ptc = pd.type_conversion as Record<string, unknown>;
assert(ptc.from === 'v2' && ptc.converted_at_ms === NOW, 'provenance: from v2 + timestamp');
assert(
  (ptc.prior as Record<string, unknown>).score === 100 &&
    (ptc.prior as Record<string, unknown>).honey_boom === true,
  'provenance carries prior score/honey_boom',
);

// ---------------------------------------------------------------------------
// 1b. Swing → putt WITH labels (carry-through, owner reversal 2026-08-03)
// ---------------------------------------------------------------------------

console.log('\n=== swing → putt label carry ===');

const puttUpdateLabeled = buildPuttConversionUpdate({
  pipeline: FAKE_PUTT_PIPELINE,
  existingDebug: SWING_ROW_DEBUG_LABELED,
  prior: PRIOR_SWING,
  nowMs: NOW,
  stepMs: STEP_MS,
});
const pdl = debugOf(puttUpdateLabeled);
const carriedBlob = pdl.putting_operator_labels as Record<string, unknown>;

assert(pdl.operator_labels === undefined, 'source swing label key removed (transformed, not lost)');
assert(carriedBlob != null && typeof carriedBlob === 'object', 'putting_operator_labels written');
assert(
  JSON.stringify(carriedBlob.labels) ===
    JSON.stringify({ takeaway: 40, top: 110, impact: 140 }),
  'TA/TOP/IMP carried name-for-name at the same frame indices',
);
assert(carriedBlob.carried_finish === 200, 'follow_through parked as sibling carried_finish');
assert(
  JSON.stringify(carriedBlob.detected) ===
    JSON.stringify({ takeaway: 77, top: 121, impact: 152 }),
  'detected snapshot is FRESH from the conversion pipeline (not the old swing snapshot)',
);
assert(
  JSON.stringify(carriedBlob.deltas) ===
    JSON.stringify({ takeaway: -37, top: -11, impact: -12 }),
  'deltas recomputed against the fresh detected (putt-save shape)',
);
assert(carriedBlob.step_ms === STEP_MS, 'step_ms = the conversion grid');
assert(carriedBlob.app_version === '1.10.4', 'original app_version preserved (authorship)');
assert(carriedBlob.labeled_at_ms === 1_785_000_000_000, 'original labeled_at_ms preserved');

// Columns = Manual recompute over carried-else-detected — parity with the
// putt save's own seams, and provably different from the detected values.
const expectedCarryTempo = computePuttingTempo(40, 110, 140, STEP_MS);
const expectedCarryScore = tempoBandScore(expectedCarryTempo?.ratio ?? null);
assert(expectedCarryTempo != null, 'non-vacuity: carried recompute yields a tempo');
assert(puttUpdateLabeled.score === expectedCarryScore, 'score = merged tempoBandScore (Manual)');
assert(
  puttUpdateLabeled.tempo_ratio === (expectedCarryTempo?.ratio ?? null),
  'tempo_ratio = merged recompute',
);
assert(
  puttUpdateLabeled.backswing_ms ===
    (expectedCarryTempo != null ? Math.round(expectedCarryTempo.backswingMs) : null),
  'backswing_ms = merged recompute (putt-save rounding)',
);
assert(
  puttUpdateLabeled.downswing_ms ===
    (expectedCarryTempo != null ? Math.round(expectedCarryTempo.downswingMs) : null),
  'downswing_ms = merged recompute (putt-save rounding)',
);
assert(puttUpdateLabeled.score !== 70 && puttUpdateLabeled.tempo_ratio !== 1.42,
  'non-vacuity: Manual columns differ from the detected pipeline values');
assert(
  (pdl.type_conversion as Record<string, unknown>).labels_carried === true,
  'provenance: labels_carried true',
);
assert(pdl.some_future_key === 'keep-me', 'carry path still preserves unknown keys');

// 1c. FIN-only stamp: payload written (data preserved), but the labels map is
// empty → corrections null → columns stay the DETECTED values (usePuttSource
// reads columns as Manual iff the labels map is non-empty).
const finOnlyDebug: Record<string, unknown> = {
  ...SWING_ROW_DEBUG,
  operator_labels: { schema: 1, phases: { follow_through: 200 } },
};
const finOnlyUpdate = buildPuttConversionUpdate({
  pipeline: FAKE_PUTT_PIPELINE,
  existingDebug: finOnlyDebug,
  prior: PRIOR_SWING,
  nowMs: NOW,
  stepMs: STEP_MS,
});
const finBlob = debugOf(finOnlyUpdate).putting_operator_labels as Record<string, unknown>;
assert(finBlob != null && finBlob.carried_finish === 200, 'FIN-only: carried_finish preserved');
assert(Object.keys(finBlob.labels as object).length === 0, 'FIN-only: labels map empty');
assert(
  finOnlyUpdate.score === 70 && finOnlyUpdate.tempo_ratio === 1.42,
  'FIN-only: columns stay detected (no Manual override)',
);
const finHelper = computeCarriedPuttLabels({
  existingDebug: finOnlyDebug,
  detectors: FAKE_PUTT_PIPELINE.detectors,
  stepMs: STEP_MS,
});
assert(finHelper != null && finHelper.corrections === null, 'FIN-only: helper corrections null');

// 1d. Carried frames that break the tempo (takeaway past detected top) →
// Manual recompute is null → columns null, exactly as a putt-mode save
// would write them (tempoBandScore(null) is null).
const badTempoUpdate = buildPuttConversionUpdate({
  pipeline: FAKE_PUTT_PIPELINE,
  existingDebug: {
    ...SWING_ROW_DEBUG,
    operator_labels: { schema: 1, phases: { takeaway: 150 } },
  },
  prior: PRIOR_SWING,
  nowMs: NOW,
  stepMs: STEP_MS,
});
assert(
  badTempoUpdate.score === null &&
    badTempoUpdate.tempo_ratio === null &&
    badTempoUpdate.backswing_ms === null &&
    badTempoUpdate.downswing_ms === null,
  'degenerate carried tempo: columns null (putt-save parity)',
);
assert(
  (debugOf(badTempoUpdate).putting_operator_labels as Record<string, unknown>) != null,
  'degenerate carried tempo: labels still persisted',
);

// 1e. Malformed source blob → carry is a no-op, byte-identical to labels-free.
const malformedUpdate = buildPuttConversionUpdate({
  pipeline: FAKE_PUTT_PIPELINE,
  existingDebug: { ...SWING_ROW_DEBUG, operator_labels: { schema: 1, phases: 'garbage' } },
  prior: PRIOR_SWING,
  nowMs: NOW,
  stepMs: STEP_MS,
});
assert(
  debugOf(malformedUpdate).putting_operator_labels === undefined &&
    malformedUpdate.score === 70,
  'malformed labels blob: no carry, detected columns (schema-guarded)',
);

// ---------------------------------------------------------------------------
// 2. Putt → swing direction + ROUND TRIP (owner A6b): swing→putt→swing must
//    leave no stale putting-only or swing-only fields in the final shape.
// ---------------------------------------------------------------------------

console.log('\n=== buildSwingConversionUpdate (putt → swing) + round trip ===');

const roundTripFrames: PoseFrame[] = [
  { timestampMs: 0, joints: createEmptyJoints(), frameWidth: 1, frameHeight: 1 },
  { timestampMs: 20, joints: createEmptyJoints(), frameWidth: 1, frameHeight: 1 },
];

const swingUpdate = buildSwingConversionUpdate({
  analysis: FAKE_SWING_ANALYSIS,
  frames: roundTripFrames,
  isLeftHanded: false,
  existingDebug: debugOf(puttUpdate), // ← round trip: feed the converted-putt debug back
  prior: PRIOR_PUTT,
  nowMs: NOW + 1,
});

assert(swingUpdate.analysis_version === 'v2', 'version flips back to v2');
assert(swingUpdate.score === 100, 'score from analysis');
assert(swingUpdate.honey_boom === false, 'honey_boom from analysis');
assert(swingUpdate.tempo_ratio === 3.0, 'tempo_ratio from analysis');
assert(swingUpdate.backswing_ms === 600, 'backswing_ms rounded (persistSwing parity)');
assert(swingUpdate.downswing_ms === 200, 'downswing_ms rounded (persistSwing parity)');
assert(Array.isArray(swingUpdate.phases), 'phases column populated');
assert(swingUpdate.phase_source === 'heuristic', 'phase_source extracted');
assert(typeof swingUpdate.pose_success_rate === 'number', 'pose_success_rate recomputed');

const sd = debugOf(swingUpdate);
assert(sd.putting === undefined, 'ROUND TRIP: stale putting blob gone');
assert(sd.putting_operator_labels === undefined, 'ROUND TRIP: no putt label record (labels-free)');
assert(sd.operator_labels === undefined, 'ROUND TRIP: no swing label record (labels-free)');
assert(
  (sd.type_conversion as Record<string, unknown>).labels_carried === undefined,
  'NO-CARRY byte-identity (putt→swing): labels_carried absent',
);
assert(sd.handedness === 'right', 'handedness present (analysis + arg agree)');
assert(sd.some_future_key === 'keep-me', 'ROUND TRIP: unknown key still preserved');
assert(sd.stop_origin === 'window_timer', 'ROUND TRIP: capture provenance still preserved');
assert(sd.frame_selection_method === 'phase_windowed', 'fresh analysis debug laid on top');
const stc = sd.type_conversion as Record<string, unknown>;
assert(stc.from === 'putt-v1', 'provenance: latest conversion wins (no stacking)');
assert((stc.prior as Record<string, unknown>).score === 90, 'provenance carries putt prior score');

// ---------------------------------------------------------------------------
// 2b. LABELED ROUND TRIP: swing→putt→swing with realistic frames — labels
//     survive both hops, follow_through is RESTORED from carried_finish
//     (owner decision), and the five scalar columns hold the regrade (Yours)
//     values per the P-101 columns convention.
// ---------------------------------------------------------------------------

console.log('\n=== labeled round trip (carry both hops + FIN restore) ===');

// Realistic frame array: 250 frames on the capture grid — regrade needs real
// timestamps (the 2-frame fixture above is deliberately degenerate).
const carryFrames: PoseFrame[] = Array.from({ length: 250 }, (_, i) => ({
  timestampMs: i * STEP_MS,
  joints: createEmptyJoints(),
  frameWidth: 1,
  frameHeight: 1,
}));

const swingUpdateCarried = buildSwingConversionUpdate({
  analysis: FAKE_SWING_ANALYSIS,
  frames: carryFrames,
  isLeftHanded: false,
  existingDebug: debugOf(puttUpdateLabeled), // ← the labeled swing→putt output
  prior: PRIOR_PUTT,
  nowMs: NOW + 1,
});
const sdc = debugOf(swingUpdateCarried);
const restoredBlob = sdc.operator_labels as Record<string, unknown>;

assert(sdc.putting === undefined, 'LABELED ROUND TRIP: stale putting blob gone');
assert(sdc.putting_operator_labels === undefined, 'LABELED ROUND TRIP: source putt label key removed');
assert(restoredBlob != null && typeof restoredBlob === 'object', 'operator_labels restored');
assert(
  JSON.stringify(restoredBlob.phases) ===
    JSON.stringify({ takeaway: 40, top: 110, impact: 140, follow_through: 200 }),
  'FIN RESTORED: phases carry TA/TOP/IMP + follow_through from carried_finish',
);
assert(
  JSON.stringify(restoredBlob.detected) ===
    JSON.stringify({ takeaway: 10, top: 55, downswing: 70, impact: 90, follow_through: 120 }),
  'detected = FRESH 5-key snapshot from the new analysis (not the putt-era snapshot)',
);
assert(
  JSON.stringify(Object.keys(restoredBlob.detected as object)) ===
    JSON.stringify(['takeaway', 'top', 'downswing', 'impact', 'follow_through']),
  'detected snapshot always carries EXACTLY the 5 swing phase keys (history Auto-fallback shape)',
);
const restoredStepMs = restoredBlob.step_ms as number;
assert(
  Math.abs(restoredStepMs - STEP_MS) < 1e-6,
  'step_ms timestamp-derived from the frames (writer parity)',
);
assert(restoredBlob.app_version === '1.10.4', 'authorship survives BOTH hops: app_version');
assert(restoredBlob.labeled_at_ms === 1_785_000_000_000, 'authorship survives BOTH hops: labeled_at_ms');

// Columns = regrade parity against the real seam, non-vacuously (tempo exists
// and differs from the analysis fixture's 3.0/600/200).
const expectedRegrade = regradeFromOperatorPhases({
  detectedPhases: FAKE_SWING_ANALYSIS.phases,
  operatorFrames: { takeaway: 40, top: 110, impact: 140, follow_through: 200 },
  frames: carryFrames,
  stepMs: restoredStepMs,
});
assert(expectedRegrade.tempo != null, 'non-vacuity: regrade produced a trustworthy tempo');
assert(swingUpdateCarried.score === expectedRegrade.score, 'score = regrade (Yours) value');
assert(swingUpdateCarried.honey_boom === expectedRegrade.honeyBoom, 'honey_boom = regrade value');
assert(
  swingUpdateCarried.tempo_ratio === (expectedRegrade.tempo?.tempoRatio ?? null),
  'tempo_ratio = regrade value',
);
assert(
  swingUpdateCarried.backswing_ms ===
    (expectedRegrade.tempo != null ? Math.round(expectedRegrade.tempo.backswingMs) : null),
  'backswing_ms = regrade value (label-save rounding)',
);
assert(
  swingUpdateCarried.downswing_ms ===
    (expectedRegrade.tempo != null ? Math.round(expectedRegrade.tempo.downswingMs) : null),
  'downswing_ms = regrade value (label-save rounding)',
);
assert(
  swingUpdateCarried.tempo_ratio !== 3.0 && swingUpdateCarried.backswing_ms !== 600,
  'non-vacuity: Yours columns differ from the Auto analysis values',
);
// Auto surfaces stay Auto: the phases column is the fresh detection, never
// the operator merge (P-101 history Auto reconstruction depends on it).
assert(
  Array.isArray(swingUpdateCarried.phases) &&
    (swingUpdateCarried.phases as { index: number }[])[0]?.index === 10,
  'phases column stays the fresh Auto detection',
);
assert(
  (sdc.type_conversion as Record<string, unknown>).labels_carried === true,
  'LABELED ROUND TRIP provenance: labels_carried true',
);
assert(sdc.some_future_key === 'keep-me', 'LABELED ROUND TRIP: unknown key survives both hops');

// ---------------------------------------------------------------------------
// 3. Headline fidelity pin (owner A6a, framing per A7):
//    Under the CURRENT implementation, empty gravityReadings does not change
//    headline score or tempo for these fixtures — gravity feeds tilt
//    correction (angles) only; calculateTempo(phases) runs on phases and
//    scoreSwing destructures only { tempo } (scoring.ts:107). If gravity is
//    intentionally introduced into tempo/score computation later, update this
//    test alongside the scoring contract.
// ---------------------------------------------------------------------------

console.log('\n=== headline fidelity: gravity affects angles, never score/tempo (current impl) ===');

// Static confident torso: shoulders + hips → spineAngle computes, so tilt
// correction has a correctable metric and actually APPLIES in the gravity run
// (non-vacuity — we prove the two runs took different angle paths).
function torsoFrame(timestampMs: number): PoseFrame {
  const joints = createEmptyJoints();
  joints.leftShoulder = { name: 'leftShoulder', x: 0.4, y: 0.3, confidence: 0.95 };
  joints.rightShoulder = { name: 'rightShoulder', x: 0.6, y: 0.31, confidence: 0.95 };
  joints.leftHip = { name: 'leftHip', x: 0.44, y: 0.55, confidence: 0.95 };
  joints.rightHip = { name: 'rightHip', x: 0.56, y: 0.55, confidence: 0.95 };
  return { timestampMs, joints, frameWidth: 1, frameHeight: 1 };
}
const torsoFrames: PoseFrame[] = [];
for (let i = 0; i < 40; i++) torsoFrames.push(torsoFrame(i * 20));
const torsoSeq: PoseSequence = { frames: torsoFrames, source: 'test' };

// ~26° forward pitch, 10 identical samples: magnitude ≈ 1g, stddev 0 —
// clears every computePhoneTilt gate (MIN_SAMPLE_COUNT 3, MAX_PITCH_STDDEV 8,
// MIN/MAX_TILT_DEG 2/30).
const gravity: GravityReading[] = Array.from({ length: 10 }, () => ({
  x: 0,
  y: -0.9,
  z: -0.436,
}));

const noGravity = analyzePoseSequence(torsoSeq, false, []);
const withGravity = analyzePoseSequence(torsoSeq, false, gravity);

const tiltNo = (noGravity.swing_debug?.tilt_correction as { correctionApplied?: boolean }) ?? {};
const tiltWith = (withGravity.swing_debug?.tilt_correction as { correctionApplied?: boolean }) ?? {};
assert(tiltWith.correctionApplied === true, 'non-vacuity: gravity run APPLIED tilt correction');
assert(tiltNo.correctionApplied !== true, 'empty-gravity run skipped tilt correction');
assert(
  (noGravity.angles?.spineAngle ?? null) !== (withGravity.angles?.spineAngle ?? null),
  'non-vacuity: spineAngle differs between the runs (gravity reached the angle path)',
);
assert(noGravity.score === withGravity.score, 'headline score identical with/without gravity');
assert(
  JSON.stringify(noGravity.tempo ?? null) === JSON.stringify(withGravity.tempo ?? null),
  'tempo identical with/without gravity',
);

// ---------------------------------------------------------------------------

console.log(`\n${'═'.repeat(55)}`);
console.log(`  Results: ${passed} passed, ${failed} failed`);
console.log(`${'═'.repeat(55)}`);
if (failed > 0) {
  console.log('⚠️  SOME TESTS FAILED');
  process.exit(1);
} else {
  console.log('✅ All convertSwingType tests passed');
}
