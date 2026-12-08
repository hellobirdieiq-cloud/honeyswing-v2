/**
 * accountLifecycle.ts — account-deletion teardown, extracted VERBATIM from
 * settings.tsx (Batch 5.3). The purge list is the contract: every local key
 * that must not survive an account deletion. accountLifecycle.test.ts pins it —
 * losing a key here silently leaks the previous account's state into the next.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from './storageKeys';
import { purgeAllOutbox } from './outbox';
import { clearQueue } from './eventBus';
import { clearCurrentSwingMotion } from './swingMotionStore';
import { clearCurrentPuttResult } from './puttResultStore';

// Lazy require for ./supabase — it transitively loads @clerk/expo which can't
// run under the plain tsx test runner. Matches lib/swingStore.ts:21.
declare function require(id: string): unknown;

/** Local state purged on account deletion. Additions need a matching test pin. */
export const ACCOUNT_PURGE_KEYS: readonly string[] = [
  STORAGE_KEYS.onboardingComplete,
  STORAGE_KEYS.profileId,
  STORAGE_KEYS.isLeftHanded,
  STORAGE_KEYS.coachCode,
  STORAGE_KEYS.pendingReferralCode,
  STORAGE_KEYS.subscriptionStatus,
  STORAGE_KEYS.localSwingCount,
  STORAGE_KEYS.todaysFocus,
  STORAGE_KEYS.ageTier,
  STORAGE_KEYS.eventQueue,
  STORAGE_KEYS.playerProfiles,
  STORAGE_KEYS.profileIdAdoptions,
];

type PurgeStorage = { multiRemove(keys: string[]): Promise<void> };
let storage: PurgeStorage = AsyncStorage;

/**
 * Remove this device's account data, fast and sensitive removals first: the
 * purge-list keys, the in-memory current swing / putt, the event queue, and
 * last the outbox files (pending video/pose, held swings, dead-letter ledger)
 * — last because that step can wait on an in-flight upload. These stores are
 * device-wide, so this also removes data left by any other account that used
 * this phone. Each step is independent: a failure is logged and the rest
 * still run. Never throws.
 */
export async function purgeLocalAccountData(): Promise<void> {
  const steps: [string, () => unknown][] = [
    ['keys', () => storage.multiRemove([...ACCOUNT_PURGE_KEYS])],
    ['currentSwing', () => clearCurrentSwingMotion()],
    ['currentPutt', () => clearCurrentPuttResult()],
    ['eventQueue', () => clearQueue()],
    ['outbox', () => purgeAllOutbox()],
  ];
  for (const [name, step] of steps) {
    try {
      await step();
    } catch (err) {
      console.error(`[HoneySwing] account purge step failed: ${name}`, err);
    }
  }
}

/**
 * Server-side account delete, then local purge. Ordering preserved from the
 * original handler: the server delete must succeed before local state is
 * dropped (a failed delete keeps the session's local state intact).
 * Navigation stays with the caller.
 */
export async function deleteAccountAndPurgeLocal(): Promise<void> {
  const { deleteAccount } = require('./supabase') as { deleteAccount: () => Promise<void> };
  await deleteAccount();
  await purgeLocalAccountData();
}

export function __setStorageForTesting(s: PurgeStorage): void {
  storage = s;
}
