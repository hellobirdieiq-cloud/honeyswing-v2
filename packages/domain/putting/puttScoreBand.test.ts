/**
 * puttScoreBand.test.ts — band cutoffs vs hand-computed expectations
 * (expectations derived from the cutoff definitions, never from
 * implementation output). Also pins the derived chain through
 * tempoBandScore so the two stay one grading system.
 *
 * Run with: npx --yes tsx packages/domain/putting/puttScoreBand.test.ts
 */

import { puttScoreBand, PUTT_BAND_GREEN_MIN, PUTT_BAND_YELLOW_MIN } from './puttScoreBand';
import { tempoBandScore } from './tempoBandScore';
import type { TempoBand } from '../swing/scoring';

let passed = 0;
let failed = 0;

function assertEq(actual: TempoBand | null, expected: TempoBand | null, label: string): void {
  if (actual === expected) {
    console.log(`  ✅ ${label} (${actual})`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label} (got ${actual}, expected ${expected})`);
    failed++;
  }
}

console.log('\n── non-finite inputs (withheld → null band, never improvised) ──');
assertEq(puttScoreBand(null), null, 'null → null');
assertEq(puttScoreBand(undefined), null, 'undefined → null');
assertEq(puttScoreBand(NaN), null, 'NaN → null');
assertEq(puttScoreBand(Infinity), null, 'Infinity → null');

console.log('\n── cutoff boundaries ──');
assertEq(puttScoreBand(95), 'green', '95 → green (formula top)');
assertEq(puttScoreBand(90), 'green', '90 → green (green floor inclusive)');
assertEq(puttScoreBand(89), 'yellow', '89 → yellow (just below green)');
assertEq(puttScoreBand(70), 'yellow', '70 → yellow (yellow floor inclusive)');
assertEq(puttScoreBand(69), 'red', '69 → red (just below yellow)');
assertEq(puttScoreBand(40), 'red', '40 → red (formula floor)');

console.log('\n── derived chain (one grading system with tempoBandScore) ──');
assertEq(puttScoreBand(tempoBandScore(1.88)), 'green', 'ratio 1.88 → 90 → green');
assertEq(puttScoreBand(tempoBandScore(1.42)), 'yellow', 'ratio 1.42 → 70 → yellow');
assertEq(puttScoreBand(tempoBandScore(3.2)), 'red', 'ratio 3.2 → 40 floor → red');
assertEq(puttScoreBand(tempoBandScore(null)), null, 'withheld ratio → null score → null band');

console.log('\n── cutoff constants sanity ──');
if (PUTT_BAND_GREEN_MIN > PUTT_BAND_YELLOW_MIN && PUTT_BAND_YELLOW_MIN > 0) {
  console.log('  ✅ green cutoff above yellow cutoff, both positive');
  passed++;
} else {
  console.log('  ❌ FAIL: cutoff ordering broken');
  failed++;
}

console.log(`\n${'═'.repeat(55)}`);
console.log(`  Results: ${passed} passed, ${failed} failed`);
console.log(`${'═'.repeat(55)}`);
if (failed > 0) {
  console.log('⚠️  SOME TESTS FAILED');
  process.exit(1);
} else {
  console.log('✅ All puttScoreBand tests passed');
}
