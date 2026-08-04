/**
 * puttScoreBand.ts — traffic-light band for a putt row, derived from the
 * BAND SCORE tempoBandScore already returns (the row's score column) — NOT
 * from a second set of ratio thresholds; tempoBandScore stays the single
 * source of putt grading. Reuses the swing TEMPO_BAND_COLORS palette via the
 * shared TempoBand key (type-only import — same exception style as
 * buildPuttRow's database.types import).
 *
 * Input contract: score is nullable (withheld putts persist score null,
 * never 0) and callers may pass undefined; any non-finite input → null band
 * (no dot color), pinned by the colocated test.
 *
 * EXTERNAL ASSUMPTION — cutoffs inherit tempoBandScore's uncalibrated adult
 * anchor (CENTER 2.0 / STEP 0.1 / TOP 95 / FLOOR 40):
 *   green  ≥ 90 ⇔ ratio within ±0.2 of 2.0 (scores 95, 90)
 *   yellow ≥ 70 ⇔ 0.2–0.6 off center (85…70)
 *   red    < 70 ⇔ more than 0.6 off center (65…40 floor)
 * The 1.88 → 90 example lands green. Recalibrate alongside the anchor from
 * the first n≥10 kid putts.
 */

import type { TempoBand } from '../swing/scoring';

export const PUTT_BAND_GREEN_MIN = 90;
export const PUTT_BAND_YELLOW_MIN = 70;

export function puttScoreBand(score: number | null | undefined): TempoBand | null {
  if (score == null || !Number.isFinite(score)) return null;
  if (score >= PUTT_BAND_GREEN_MIN) return 'green';
  if (score >= PUTT_BAND_YELLOW_MIN) return 'yellow';
  return 'red';
}
