/**
 * accountLifecycle.test.ts — Batch 5.3 validation
 *
 * Run with: npx tsx lib/accountLifecycle.test.ts
 *
 * Pins the ACCOUNT_PURGE_KEYS contract (every STORAGE_KEYS value) and runs
 * purgeLocalAccountData against fakes. deleteAccountAndPurgeLocal itself is
 * supabase-bound (lazy-required) and verified on-device, not here.
 */

import {
  ACCOUNT_PURGE_KEYS,
  purgeLocalAccountData,
  __setStorageForTesting,
} from './accountLifecycle';
import { STORAGE_KEYS } from './storageKeys';
import * as outbox from './outbox';
import * as evb from './eventBus';

let passed = 0;
let failed = 0;

function group(name: string): void {
  console.log(`\n── ${name} ──`);
}

function assert(condition: boolean, label: string): void {
  if (condition) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

group('purge list membership (all 12 keys, exact)');
const EXPECTED = [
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
assert(ACCOUNT_PURGE_KEYS.length === 12, `exactly 12 keys (got ${ACCOUNT_PURGE_KEYS.length})`);
assert(
  Object.values(STORAGE_KEYS).every((k) => ACCOUNT_PURGE_KEYS.includes(k)),
  'every STORAGE_KEYS value is purged (a new key must be added here or fail)',
);
for (const key of EXPECTED) {
  assert(ACCOUNT_PURGE_KEYS.includes(key), `includes ${key}`);
}

group('key values are real AsyncStorage keys');
for (const key of ACCOUNT_PURGE_KEYS) {
  assert(typeof key === 'string' && key.length > 0, `${key} is a non-empty string`);
}
assert(new Set(ACCOUNT_PURGE_KEYS).size === ACCOUNT_PURGE_KEYS.length, 'no duplicate keys');

function seedEventBus(): void {
  evb.__resetForTesting();
  const store = new Map<string, string>();
  evb.__setStorageForTesting({
    async getItem(k) { return store.get(k) ?? null; },
    async setItem(k, v) { store.set(k, v); },
  });
  evb.__setSupabaseForTesting({
    async upsertEvents() { return { error: null }; },
    async getUserId() { return 'u'; },
  });
  evb.emit('tip.shown', { swingId: null, metricKey: 'm', tier: 'full', displayContext: 'visual_coach' });
}

async function settle(): Promise<void> {
  await evb.__whenReady();
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
}

async function runPurge(): Promise<void> {
  const noOutboxFs = {
    documentDirectory: 'file:///doc/',
    async readDirectoryAsync() { throw new Error('ENOENT'); },
    async deleteAsync() {},
  } as unknown as outbox.FsAdapter;

  group('purgeLocalAccountData removes the 12 keys and clears the event queue');
  {
    const removed: string[][] = [];
    __setStorageForTesting({ async multiRemove(keys) { removed.push(keys); } });
    outbox.__resetForTesting();
    outbox.__setFsForTesting(noOutboxFs);
    seedEventBus();
    await settle();
    assert(evb.__getQueueForTesting().length >= 1, 'event queue holds events before the purge');

    await purgeLocalAccountData();

    assert(removed.length === 1 && removed[0].length === 12, 'multiRemove called once with 12 keys');
    assert(evb.__getQueueForTesting().length === 0, 'event queue emptied');
  }

  // Step order is keys → currentSwing → currentPutt → eventQueue → outbox, so
  // the FIRST step is the one made to fail here; the later ones must still run.
  group('one failing step does not skip the rest');
  {
    __setStorageForTesting({ async multiRemove() { throw new Error('disk'); } });
    const deleted: string[] = [];
    outbox.__resetForTesting();
    outbox.__setFsForTesting({
      documentDirectory: 'file:///doc/',
      async readDirectoryAsync() { return ['x']; },
      async deleteAsync(path: string) { deleted.push(path); },
    } as unknown as outbox.FsAdapter);
    seedEventBus();
    await settle();
    let threw = false;
    try { await purgeLocalAccountData(); } catch { threw = true; }
    assert(!threw, 'purge resolves even when the key removal throws');
    assert(evb.__getQueueForTesting().length === 0, 'event queue still emptied after the keys step failed');
    assert(deleted.some((d) => d.includes('outbox/x')), 'outbox entry still deleted after the keys step failed');
    assert(deleted.some((d) => d.includes('outbox/held')), 'held/ still deleted after the keys step failed');
  }

  outbox.__setFsForTesting(null);
  outbox.__resetForTesting();
  evb.__resetForTesting();

  console.log(`\n${'═'.repeat(55)}`);
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  console.log(`${'═'.repeat(55)}`);
  if (failed > 0) {
    console.log('⚠️  SOME TESTS FAILED');
    process.exit(1);
  } else {
    console.log('✅ All tests passed — account purge contract pinned');
  }
}

runPurge().catch((err) => {
  console.error('test harness crashed:', err);
  process.exit(1);
});
