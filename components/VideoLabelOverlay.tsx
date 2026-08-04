import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet } from 'react-native';
import { DELTA_WARN, type LabelEvent, type LabelSaveState } from './PhaseLabelBar';
import { LabelScrubber } from './LabelScrubber';
import { isStampModified } from '@/lib/labelDirtyState';

/**
 * VideoLabelOverlay + LabelControlsBelow — full-swing operator labeling,
 * edge-layout v2 (FIX 4b). The subject is center-frame, so on-video controls
 * hug the EDGES of the stage:
 *   - top strip: frame counter (< 214 / 350 >, tap → numeric input) centered,
 *     collapse control right-aligned;
 *   - left rail −5/−1 and right rail +1/+5, vertically centered, with
 *     press-and-hold repeat (FIX 6b);
 *   - phase-colored precision scrubber above the chip row (FIX 6c,
 *     LabelScrubber — the host's scrub trio owns coalescing/definitive seek);
 *   - bottom row: the phase chips in one line, fixed height (single-tap
 *     stamp — no layout jump; no idle hint text).
 * Everything else (delta summary, Reset, Save, save-error, save readout)
 * renders OFF the video via LabelControlsBelow.
 *
 * FIX 4c: the blue [Label ▴] tab on the video is the ONLY label-mode control —
 * the host expands via the tab and collapses via Label ▾ or a video-surface
 * tap (host-side tap-catcher; chips/rails/scrubber render as LATER siblings,
 * so they always win the touch — the catcher only sees bare video taps).
 *
 * FIX 6a: label mode = PAUSED — the host pauses on expand and hides the play
 * button while expanded; every seek issued from this overlay stays paused.
 *
 * Interaction contract (v4 — sourced two-line chips + verb-prefixed rows):
 *   - PHASE CHIPS ("Go to:" row) = PURE NAVIGATION: tap = paused seek to the
 *     chip's current frame (operator stamp if present, else detected). Chips
 *     NEVER stamp and hold no selection state. The title names its SOURCE:
 *     line 1 = full phase word, line 2 = "You N" (stamped) / "Auto N"
 *     (detected only) / "—" dimmed (neither — the tap no-ops). Green saved /
 *     amber modified-unsaved treatments are display-only.
 *   - STAMP ROW ("Mark as: [Takeaway][Top][Impact][Finish]", between scrubber
 *     and chips, always visible while expanded) is the ONLY stamp path: tap
 *     stamps that phase at the CURRENT playhead frame (latest-wins),
 *     confirmed by the FLASH_MS highlight on the corresponding chip. The
 *     four mini buttons are visually identical at all times. NO seek in the
 *     stamp path.
 *   - Delta tokens below the video (LabelControlsBelow) also seek to the
 *     detected frame (tap = paused seek).
 * Both rows' Texts set allowFontScaling={false}: the four-across widths are
 * computed for Menlo 11pt at 375pt screens (sub-5pt margins) — Dynamic Type
 * scaling would clip or wrap this dense operator control. Deliberate
 * accessibility tradeoff, scoped to this panel only; do NOT set it globally.
 * This DIVERGES from PhaseLabelBar's two-tap arm — the putting screen keeps
 * that panel unchanged; reconcile in the P-103 extraction.
 */

// DELTA_WARN imported from PhaseLabelBar — one batch-±3 contract, see the
// EXTERNAL ASSUMPTION note on its export.
const FLASH_MS = 600;
/** 3a confirm-reset escape (EXTERNAL-ASSUMPTION tunable): the armed
 *  "Confirm reset?" state auto-reverts to "Reset labels" after this long. */
const RESET_CONFIRM_MS = 3000;
/** FIX 6b hold-to-repeat (EXTERNAL-ASSUMPTION tunables): initial delay before
 *  the step repeats, then the repeat cadence. */
const STEP_HOLD_DELAY_MS = 350;
const STEP_HOLD_INTERVAL_MS = 80;
/** Height the absolute-positioned chip row occupies (chip 50 + 2×2 padding —
 *  vertical padding compressed from 8 to make room for the stamp row without
 *  covering more video; chips keep their 50pt size). */
const CHIP_ROW_HEIGHT = 54;
/** Slim stamp row ("Mark as:") between the chip row and the scrubber. */
const STAMP_ROW_HEIGHT = 24;
/** The old 10pt scrubber↔chip gap is spent on the stamp row: band total is
 *  54+24 = 78 vs the previous 66+10 = 76 — ~2pt more video covered, the
 *  compression floor with chips pinned at 50pt. */
const SCRUBBER_CHIP_GAP = 0;
/** Fixed prefix column shared by BOTH verb rows ("Mark as:" / "Go to:").
 *  A FIXED width — not intrinsic — is what makes the four flex:1 columns
 *  start at the same x with the same width in both rows, so each stamp
 *  button sits directly above its phase chip. EXTERNAL ASSUMPTION
 *  (estimate): the wider prefix "Mark as:" measures ~46pt at 11pt system
 *  semibold; 50 leaves slack — verify no clip on device (numberOfLines={1}
 *  turns an overflow into visible truncation, not a row-height break). */
const PREFIX_COL_WIDTH = 50;
/** Customer-facing phase words (stamp buttons + chip title line). Full words
 *  per owner decision — "TA" was the only truly cryptic tag; hosts keep the
 *  short LabelEvent.label (ev.key is the lookup, label the fallback).
 *  Width-checked at 375pt screens (stage = screenW−48): worst chip line is
 *  8 Menlo-11 chars ("Takeaway" / "Auto 350") = 53.0pt vs a 57.25pt text
 *  box behind the shared 50pt prefix column (chip paddingHorizontal 0 —
 *  centered text keeps its own inset) — holds only while frame numbers stay
 *  ≤3 digits (4s clips at ≤120fps → ≤480 frames) and fonts don't scale
 *  (allowFontScaling={false} on these rows). */
const PHASE_WORDS: Record<string, string> = {
  takeaway: 'Takeaway',
  top: 'Top',
  impact: 'Impact',
  follow_through: 'Finish',
};

export function VideoLabelOverlay({
  events,
  frameCount,
  videoIdx,
  seekToFrame,
  labels,
  savedLabels,
  onStamp,
  onCollapse,
  phases,
  scrubBegin,
  scrubUpdate,
  scrubEnd,
}: {
  events: LabelEvent[];
  frameCount: number;
  videoIdx: number;
  seekToFrame: (index: number, opts?: { autoPlay?: boolean }) => void;
  labels: Record<string, number | undefined>;
  /** Last-saved snapshot — a chip whose stamp differs from its saved value
   *  renders "modified, unsaved" (amber) until Save commits it. Derived
   *  per-render from equality; never a tracked flag. */
  savedLabels?: Partial<Record<string, number>> | null;
  onStamp: (key: string, frame: number) => void;
  onCollapse: () => void;
  /** FIX 6c scrubber inputs + 3b live boundaries: the host passes detected
   *  phases merged with the CURRENT unsaved stamps (a stamp moves its tick
   *  immediately; reset reverts). `operator` marks stamped boundaries —
   *  the scrubber renders them solid, auto-only ones dimmer. Plus the
   *  clock's coalesced scrub trio. */
  phases: { phase: string; index: number; operator?: boolean }[] | null;
  scrubBegin: () => void;
  scrubUpdate: (frame: number) => void;
  scrubEnd: (frame: number) => void;
}) {
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [frameInputOpen, setFrameInputOpen] = useState(false);
  const [frameInputText, setFrameInputText] = useState('');

  // Reset lives below the stage — kill a stale stamp flash when the host
  // wipes the label set out from under us.
  const stampedCount = events.filter((ev) => labels[ev.key] != null).length;
  useEffect(() => {
    if (stampedCount === 0) setFlashKey(null);
  }, [stampedCount]);

  const clampFrame = (f: number) => Math.min(Math.max(0, f), Math.max(0, frameCount - 1));

  // FIX 6b hold-to-repeat: press-in fires the first step immediately (single
  // tap = one step, unchanged), then after STEP_HOLD_DELAY_MS repeats every
  // STEP_HOLD_INTERVAL_MS until press-out/cancel. The running frame lives in
  // the ref (not the videoIdx prop) so the repeat cadence never races the
  // render round-trip; every seek is paused and clamped at clip bounds.
  const holdRef = useRef<{
    delay: ReturnType<typeof setTimeout> | null;
    interval: ReturnType<typeof setInterval> | null;
    frame: number;
  }>({ delay: null, interval: null, frame: 0 });
  const stopHold = () => {
    const h = holdRef.current;
    if (h.delay != null) clearTimeout(h.delay);
    if (h.interval != null) clearInterval(h.interval);
    h.delay = null;
    h.interval = null;
  };
  const startHold = (delta: number) => {
    stopHold();
    const h = holdRef.current;
    h.frame = clampFrame(videoIdx + delta);
    seekToFrame(h.frame, { autoPlay: false });
    h.delay = setTimeout(() => {
      h.delay = null;
      h.interval = setInterval(() => {
        const next = clampFrame(h.frame + delta);
        if (next === h.frame) return; // clamped at a clip bound — hold, don't re-seek
        h.frame = next;
        seekToFrame(next, { autoPlay: false });
      }, STEP_HOLD_INTERVAL_MS);
    }, STEP_HOLD_DELAY_MS);
  };
  useEffect(() => stopHold, []);

  const flash = (key: string) => {
    setFlashKey(key);
    setTimeout(() => setFlashKey((k) => (k === key ? null : k)), FLASH_MS);
  };

  // v3: chips NAVIGATE — paused seek to the chip's current frame (operator
  // stamp wins over detected). No stamp, no selection state.
  const onChipTap = (ev: LabelEvent) => {
    const target = labels[ev.key] ?? ev.detectedFrame;
    if (target == null) return;
    seekToFrame(clampFrame(target), { autoPlay: false });
  };

  // v3: the stamp row is the ONLY stamp path — marks the phase at the
  // CURRENT playhead frame (latest-wins). NO seek; the flash on the
  // corresponding chip + its ✓/fN title confirm the write.
  const onStampTap = (key: string) => {
    onStamp(key, videoIdx);
    flash(key);
  };

  const submitFrameInput = () => {
    const n = parseInt(frameInputText, 10);
    if (Number.isFinite(n)) seekToFrame(clampFrame(n), { autoPlay: false });
    setFrameInputOpen(false);
    setFrameInputText('');
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Top strip: frame counter centered, collapse right */}
      <View style={styles.topStrip}>
        <View style={styles.topStripSide} />
        {frameInputOpen ? (
          <TextInput
            style={[styles.frameBox, styles.frameInput]}
            value={frameInputText}
            onChangeText={setFrameInputText}
            keyboardType="number-pad"
            autoFocus
            onSubmitEditing={submitFrameInput}
            onBlur={submitFrameInput}
            placeholder={`f${videoIdx}`}
            placeholderTextColor="#666"
          />
        ) : (
          <Pressable
            style={styles.frameBox}
            onPress={() => {
              setFrameInputText(String(videoIdx));
              setFrameInputOpen(true);
            }}
          >
            {/* FIX 6d: < current / total > — arrows keep accent blue
                (interactivity cue), numbers solid white for contrast over
                bright footage. */}
            <Text style={styles.frameText}>
              {'<'}<Text style={styles.frameTextNum}> {videoIdx} / {frameCount} </Text>{'>'}
            </Text>
          </Pressable>
        )}
        <Pressable style={styles.topStripSide} onPress={onCollapse} hitSlop={8}>
          {/* Same treatment as the collapsed [Label ▴] tab: dark pill, white
              label, blue caret only — deliberately distinct from the frame
              counter's bordered white-numbers/blue-arrows pill. */}
          <Text style={styles.collapseText}>
            Label <Text style={styles.collapseCaret}>▾</Text>
          </Text>
        </Pressable>
      </View>

      {/* Edge rails — press-and-hold repeats the step (FIX 6b). Fine step on
          top, coarse below; same row = same magnitude across the two rails. */}
      <View style={[styles.rail, styles.railLeft]} pointerEvents="box-none">
        <Pressable style={styles.railBtn} onPressIn={() => startHold(-1)} onPressOut={stopHold}>
          <Text style={styles.railText}>−1</Text>
        </Pressable>
        <Pressable style={styles.railBtn} onPressIn={() => startHold(-5)} onPressOut={stopHold}>
          <Text style={styles.railText}>−5</Text>
        </Pressable>
      </View>
      <View style={[styles.rail, styles.railRight]} pointerEvents="box-none">
        <Pressable style={styles.railBtn} onPressIn={() => startHold(1)} onPressOut={stopHold}>
          <Text style={styles.railText}>+1</Text>
        </Pressable>
        <Pressable style={styles.railBtn} onPressIn={() => startHold(5)} onPressOut={stopHold}>
          <Text style={styles.railText}>+5</Text>
        </Pressable>
      </View>

      {/* FIX 6c: precision scrubber — thin phase-colored track above the chip
          row; tap = absolute paused seek, drag = relative whole-frame
          precision (vertical bands). box-none wrapper: only the 44pt hit
          strip takes touches. */}
      <View style={styles.scrubberWrap} pointerEvents="box-none">
        <LabelScrubber
          frameCount={frameCount}
          videoIdx={videoIdx}
          phases={phases}
          scrubBegin={scrubBegin}
          scrubUpdate={scrubUpdate}
          scrubEnd={scrubEnd}
        />
      </View>

      {/* v3 stamp row — the ONLY stamp path. Always visible while expanded;
          the four mini buttons are visually identical at all times. The
          current frame is NOT repeated here — the top-center counter pill
          already shows it. */}
      <View style={styles.stampRow}>
        <Text style={styles.stampLabel} allowFontScaling={false} numberOfLines={1}>
          Mark as:
        </Text>
        {events.map((ev) => (
          <Pressable
            key={ev.key}
            style={styles.stampBtn}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => onStampTap(ev.key)}
          >
            <Text style={styles.stampBtnText} allowFontScaling={false}>
              {PHASE_WORDS[ev.key] ?? ev.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Bottom chip row — one line, fixed height. v4: tap = paused seek to
          the chip's current frame (stamp wins over detected) — navigation
          only ("Go to:"); the stamp row above is the sole stamp path. Titles
          name their source: "You N" / "Auto N" / dimmed "—". */}
      <View style={styles.chipRow}>
        <Text style={styles.stampLabel} allowFontScaling={false} numberOfLines={1}>
          Go to:
        </Text>
        {events.map((ev) => {
          const stamped = labels[ev.key];
          const flashing = flashKey === ev.key;
          // "Modified, unsaved": stamp differs from its SAVED value → amber
          // until Save commits. Saved-and-equal stays green; never-saved
          // stamps keep the standard stamped treatment.
          const modified = isStampModified(ev.key, labels, savedLabels ?? null);
          // Neither a stamp nor a detected frame: the tap no-ops (onChipTap
          // guard) — dim the whole chip so it reads non-interactive. Kept a
          // plain Pressable on purpose; no disabled prop.
          const idle = stamped == null && ev.detectedFrame == null;
          const lineState = [
            stamped != null && styles.chipTextStamped,
            modified && styles.chipTextModified,
            idle && styles.chipTextIdle,
          ];
          return (
            <Pressable
              key={ev.key}
              style={[
                styles.chip,
                stamped != null && styles.chipStamped,
                modified && styles.chipModified,
                flashing && styles.chipFlash,
              ]}
              onPress={() => onChipTap(ev)}
            >
              <Text style={[styles.chipTitle, ...lineState]} allowFontScaling={false}>
                {PHASE_WORDS[ev.key] ?? ev.label}
              </Text>
              <Text style={[styles.chipSub, ...lineState]} allowFontScaling={false}>
                {stamped != null
                  ? `You ${stamped}`
                  : ev.detectedFrame != null
                    ? `Auto ${ev.detectedFrame}`
                    : '—'}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function LabelControlsBelow({
  events,
  labels,
  seekToFrame,
  onResetLabels,
  dirty,
  onDiscardChanges,
  onSave,
  saveButtonLabel,
  saveState,
  saveDisabledReason,
  saveSummary,
  saveError,
}: {
  events: LabelEvent[];
  labels: Record<string, number | undefined>;
  seekToFrame: (index: number, opts?: { autoPlay?: boolean }) => void;
  onResetLabels: () => void;
  /** Derived from equality with the last-saved snapshot (host-computed,
   *  labelDirtyState.diffLabelStamps) — while true, the reset slot morphs to
   *  "Discard changes" (restorative: NO confirmation) and restores the
   *  snapshot via onDiscardChanges. When false, the slot is today's
   *  "Reset labels" with the confirm-with-escape flow. */
  dirty: boolean;
  onDiscardChanges: () => void;
  onSave?: () => void;
  saveButtonLabel: string;
  saveState: LabelSaveState;
  saveDisabledReason?: string;
  saveSummary?: string | null;
  saveError?: string | null;
}) {
  const [resetArmed, setResetArmed] = useState(false);
  const stampedCount = events.filter((ev) => labels[ev.key] != null).length;

  // The confirm flow belongs only to the clean-state "Reset labels" — if a
  // stamp lands while armed (state flips to dirty), disarm instead of
  // letting the red confirm styling bleed into the Discard morph.
  useEffect(() => {
    if (dirty) setResetArmed(false);
  }, [dirty]);

  // 3a confirm-reset escape: the armed state auto-reverts after
  // RESET_CONFIRM_MS, and any touch inside this panel OTHER than the reset
  // button cancels it immediately. onTouchStart is passive (never claims the
  // responder), so the cancelling tap is NOT swallowed — delta tokens and
  // Save still receive it; the reset button stops propagation so its own
  // confirm tap can't disarm itself. Taps outside the panel (video stage)
  // fall back to the timer.
  useEffect(() => {
    if (!resetArmed) return;
    const t = setTimeout(() => setResetArmed(false), RESET_CONFIRM_MS);
    return () => clearTimeout(t);
  }, [resetArmed]);
  const cancelResetConfirm = () => {
    if (resetArmed) setResetArmed(false);
  };

  return (
    <View style={styles.belowContainer} onTouchStart={cancelResetConfirm}>
      {/* Delta token line — tap seeks (paused) to the detected frame. Since
          the single-tap chip change, this is the ONLY route to the app's
          detected guess. */}
      <View style={styles.deltaLine}>
        {events.map((ev) => {
          const you = labels[ev.key];
          const auto = ev.detectedFrame;
          const delta = you != null && auto != null ? you - auto : null;
          const warn = delta != null && Math.abs(delta) > DELTA_WARN;
          return (
            <Pressable
              key={ev.key}
              onPress={() => {
                if (ev.detectedFrame == null) return;
                seekToFrame(ev.detectedFrame, { autoPlay: false });
              }}
            >
              <Text style={styles.deltaLabel}>
                {PHASE_WORDS[ev.key] ?? ev.label}{' '}
                <Text style={[styles.deltaValue, warn && styles.deltaWarn]}>
                  {delta != null
                    ? `Δ${delta > 0 ? '+' : ''}${delta}`
                    : you != null
                      ? `f${you}`
                      : '—'}
                </Text>
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Reset + Save */}
      <View style={styles.actionRow}>
        <Pressable
          style={[styles.resetBtn, resetArmed && styles.resetArmed]}
          onTouchStart={(e) => e.stopPropagation()}
          onPress={() => {
            if (dirty) {
              // Restorative, not destructive — restores the last-saved
              // snapshot immediately, NO confirmation. The morph back to
              // "Reset labels" falls out of the derived dirty flag.
              setResetArmed(false);
              onDiscardChanges();
            } else if (resetArmed) {
              onResetLabels();
              setResetArmed(false);
            } else if (stampedCount > 0) {
              setResetArmed(true);
            }
          }}
        >
          <Text style={[styles.resetText, resetArmed && styles.resetTextArmed]}>
            {dirty ? 'Discard changes' : resetArmed ? 'Confirm reset?' : 'Reset labels'}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.saveBtn, saveState !== 'ready' && styles.saveBtnDisabled]}
          disabled={saveState !== 'ready'}
          onPress={onSave}
        >
          <Text style={styles.saveText}>
            {saveState === 'saving'
              ? 'Saving…'
              : saveState === 'saved'
                ? '✓ Saved'
                : saveButtonLabel}
          </Text>
        </Pressable>
      </View>
      {saveState === 'disabled' && saveDisabledReason != null && (
        <Text style={styles.disabledReason}>{saveDisabledReason}</Text>
      )}
      {saveSummary != null && <Text style={styles.saveSummary}>{saveSummary}</Text>}
      {saveError != null && <Text style={styles.saveError}>{saveError}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  // ── on-video ──
  topStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)', // lighter than the other strips: more video shows through
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  topStripSide: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  collapseText: {
    color: '#FFF', // white label; the caret span is the sole blue accent
    fontSize: 13,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 10,
    overflow: 'hidden', // clips the bg to the rounded corners on iOS
  },
  collapseCaret: {
    color: '#0A84FF',
  },
  frameBox: {
    // Rail treatment, lighter (rails 0.6) — composites over the 0.45 strip so
    // the numbers get a dark patch on bright video without darkening the strip.
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: '#0A84FF',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameText: {
    color: '#0A84FF',
    fontSize: 14,
    fontFamily: 'Menlo',
    fontWeight: '700',
  },
  frameTextNum: {
    color: '#FFF',
  },
  frameInput: {
    color: '#FFF',
    fontSize: 14,
    fontFamily: 'Menlo',
    minWidth: 84,
    paddingVertical: 4,
    textAlign: 'center',
  },
  rail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    gap: 8,
  },
  railLeft: { left: 8 },
  railRight: { right: 8 },
  railBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: 1,
    borderColor: '#333',
    alignItems: 'center',
    justifyContent: 'center',
  },
  railText: {
    color: '#FFF',
    fontSize: 14,
    fontFamily: 'Menlo',
    fontWeight: '700',
  },
  scrubberWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: CHIP_ROW_HEIGHT + STAMP_ROW_HEIGHT + SCRUBBER_CHIP_GAP,
    paddingHorizontal: 14,
  },
  // v3 stamp row — slim band between scrubber and chips, same backdrop as
  // the chip row so the two read as one bottom band.
  stampRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: CHIP_ROW_HEIGHT,
    height: STAMP_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  stampLabel: {
    width: PREFIX_COL_WIDTH, // fixed: column alignment across the two rows
    color: '#999',
    fontSize: 11,
    fontWeight: '600',
  },
  stampBtn: {
    flex: 1,
    height: 22,
    borderWidth: 1,
    borderColor: '#777',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontFamily: 'Menlo',
    fontWeight: '700',
  },
  chipRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center', // centers the "Go to:" prefix against the 50pt chips
    gap: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  chip: {
    flex: 1,
    height: 50, // fixed — no layout jump on stamp; two Menlo-11 lines ≈ 26pt fit inside
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 0, // width budget — see the PHASE_WORDS note; centered
    //                       text keeps a ≥2pt visual inset from the border
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipStamped: {
    borderColor: '#30D158',
    backgroundColor: '#30D15818',
  },
  // "Modified, unsaved" — armed/flash GOLD family: the stamp differs from
  // its saved value until Save commits it.
  chipModified: {
    borderColor: '#FFD60A',
    backgroundColor: '#FFD60A18',
  },
  chipFlash: {
    backgroundColor: '#FFD60A33',
  },
  // Two-line chip title: line 1 phase word (white), line 2 source + frame
  // ("You N" / "Auto N" / "—"). fontSize 11 is the computed-width floor for
  // full words behind the row prefix — do not raise without re-running the
  // width math in the PHASE_WORDS note.
  chipTitle: {
    color: '#FFF',
    fontSize: 11,
    fontFamily: 'Menlo',
    fontWeight: '700',
  },
  chipSub: {
    color: '#999', // detected-only default — the machine guess recedes vs "You"
    fontSize: 11,
    fontFamily: 'Menlo',
    fontWeight: '700',
  },
  chipTextStamped: {
    color: '#30D158',
  },
  chipTextModified: {
    color: '#FFD60A',
  },
  // Neither source has a frame — dim to read non-interactive (tap no-ops).
  chipTextIdle: {
    color: '#5A5A5E',
  },
  // ── below-stage ──
  belowContainer: {
    backgroundColor: '#141416',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  // Full phase words (PHASE_WORDS — one vocabulary with the stage rows).
  // Width-checked at 375pt: four tokens with 2-digit deltas = 296.9pt vs a
  // 303pt line (label 11 + value 13, gap 8) — single line. Two 3-digit
  // deltas (possible ≤480 frames) can exceed it: flexWrap stays as the
  // graceful path, which is also why this row does NOT set
  // allowFontScaling={false} — it wraps rather than clips.
  deltaLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 2,
  },
  // Δ value carries the visual weight; the phase label recedes.
  deltaLabel: {
    color: '#777',
    fontSize: 11,
    fontFamily: 'Menlo',
  },
  deltaValue: {
    color: '#E5E5EA',
    fontSize: 13,
    fontFamily: 'Menlo',
    fontWeight: '700',
  },
  deltaWarn: {
    color: '#FF9F0A',
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  resetBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#555',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  resetArmed: {
    borderColor: '#FF453A',
    backgroundColor: '#FF453A22',
  },
  resetText: {
    color: '#AAA',
    fontSize: 14,
    fontWeight: '600',
  },
  resetTextArmed: {
    color: '#FF6961',
  },
  saveBtn: {
    flex: 1.4,
    backgroundColor: '#0A84FF',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: '#333',
  },
  saveText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  disabledReason: {
    color: '#888',
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  saveSummary: {
    color: '#30D158',
    fontSize: 12,
    fontFamily: 'Menlo',
    textAlign: 'center',
    marginTop: 8,
  },
  saveError: {
    color: '#FF6961',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
});
