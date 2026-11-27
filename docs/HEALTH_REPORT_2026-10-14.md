# HoneySwing Health Report — 2026-10-14

Canonical status document. Supersedes the chat-side v1–v5 reports. Every fact cites a file:line, a commit hash, a command run on 2026-10-14, or "operator, 2026-10-14". "UNVERIFIED" means not proven, with the tool that would settle it. Counts state their denominator.

Sources: Claude Code status map, Q1–Q9 report, build-96 check, reviews 1–2, merge commit `e52f72e`, operator's Supabase query, App Store Connect screens, operator's phone, and the EAS commands listed under "Update system".

## Short version

- The public App Store app (1.10.1, build 96) works and contains none of the July features (putting, label mode, PUTT TEST, type conversion).
- The update system is a latent danger, not an active one: 12 OTA updates were published in May 2026, but zero channels exist today and build 96 has no channel. The runtime pin must be fixed before any channel is created.
- Code is healthy today: 69 test files, 68 passed, 1 failed (the parked DTL suite), run 2026-10-14.
- Hardware testing stopped on 2026-08-03. Builds 102–110 ran on a phone from 2026-07-18 to 2026-08-03; build 112 and later never have.
- The score is unproven: 2 of the 30 labeled face-on swings the detector plan needs exist in the repo.
- Almost no users are evidenced beyond the operator's household and one coach.
- The next App Store version (1.10.5 from main) would be the first to bring putting, label mode, and swing↔putt conversion to the public unless gated.

## Versions

- App Store: 1.10.1, build 96, "Ready for Distribution" (operator, 2026-10-14). Build 96 = commit `c181ada`, built 2026-07-02, production profile, store distribution, runtime "1.0.0" (`eas build:list`; `eas build:view 44cfe58b-7708-41a2-8861-944c940fc89a`).
- Operator phone: TestFlight 1.10.4 (operator, 2026-10-14). The exact build out of 100–112 is UNVERIFIED (TestFlight app shows it).
- Newest build: 112, commit `dd56327`, 2026-08-04, version 1.10.4 (`eas build:list`).
- Version 1.10.3 (commit `76acf15`) never got a build; build 99 is 1.10.2 and build 100 is 1.10.4 (`eas build:list`).
- PUTT TEST first appears in `27d4958` (2026-07-15), which is build 98, 1.10.1, TestFlight only (`git log -S'putting-tracker-test' -- app/(tabs)/settings.tsx`). `git merge-base --is-ancestor 27d4958 c181ada` → not in build 96.
- Release tags stop at `v1.9.6-submitted` 2026-04-21: 13 submission tags from 03-19 to 04-21 (`git tag`), 1 developer-initiated rejection (`73eded2`), none for July.
- Main: `e52f72e` (2026-10-14), 1 commit ahead of origin, not pushed (`git rev-list --left-right --count origin/main...main` → 0 1). Working tree: untracked `scripts/exportTransitionWindow.ts` only.

### Update system (checked 2026-10-14)

- Published OTA updates: 12 update groups listed, all on branch `clean-release`, runtime "1.0.0", platform iOS (`eas update:list --all --json`; 12 of 12 entries on the returned page). Newest: 2026-05-14, commit `7bc9998`, "feat(clinic): structured spine angle display" (`eas update:view 3fa1a280-78e7-44c7-bb15-f079131f7ba4`). Whether older pages exist beyond the 12: UNVERIFIED (EAS dashboard).
- All 12 published updates sit on branch `clean-release` at runtime "1.0.0" (`eas branch:list`). Rule: do not create any channel and do not run `eas update` until a new binary with a fixed runtime policy ships. Operator's stated reason (approved inline): a channel pointing at `clean-release` would serve the 2026-05-14 update (`7bc9998`) to runtime-1.0.0 builds, including App Store build 96. On the code evidence, builds 81–112 were made with no channel (`eas.json` never had one, `eas build:view` shows no Channel line), and a build without an embedded channel does not request from any channel, so the immediate exposure is future builds that embed a channel while still on runtime "1.0.0". Whether an un-channeled build can be served: UNVERIFIED (Expo EAS Update docs or a test OTA to a dev build). The rule holds either way.
- Channels: zero (`eas channel:list --json` → `currentPage: []`). Branches: one, `clean-release` (`eas branch:list`). `eas.json` has never contained a channel (`git log -S'channel' -- eas.json` → empty; `eas.json:1-27` today).
- Build 96 channel: none (`eas build:view` prints Profile, Distribution, SDK, Runtime, Version, Commit and no Channel line).
- Can build 96 receive an update today: NO by the evidence chain. No channel exists, the build was made without one, so an update request cannot resolve to a branch. Residual UNVERIFIED: whether a channel existed in May 2026 and was later deleted, and whether any May update ever reached a device (EAS dashboard update history).
- Runtime "1.0.0" is shared by builds 81 through 112, 32 of the 40 builds listed; builds 70–80 report no runtime (`eas build:list --limit 40`). `app.json:74` still pins "1.0.0"; `app/_layout.tsx:91-103` checks, fetches, and reloads on every launch with no condition.

## Scorecard

- 🟢 Tests: 69 files, 68 passed, 1 failed (`packages/domain/swing/phaseDetectionDTL.test.ts`, owner-parked), `npm test` 2026-10-14. TypeScript clean and lint 8 per the last recorded gate (`88fbdce`, 2026-08-03); not re-run today.
- 🟢 Label saving: production `merge_swing_debug` is `LANGUAGE sql`, `SET search_path TO ''`, body `update public.swings set swing_debug = coalesce(swing_debug, '{}'::jsonb) || patch where id = swing_id;`, not SECURITY DEFINER (operator, 2026-10-14). The repo matches via `e52f72e` (migration `supabase/migrations/20261014120000_merge_swing_debug_match_prod.sql`; verified by the prior session's Check 5).
- 🟢 Public app: no PUTT TEST, no label mode, no putting, no putting native code in build 96 (`git show c181ada:app/(tabs)/settings.tsx`; `git ls-tree -r c181ada` has no file named Putting).
- 🟡 Privacy label: 8 data types declared (operator, 2026-10-14); 3 categories used by the `events` table are not declared (see Kids and privacy).
- 🟡 Docs: 8 docs, 1 commit message, and 7 code comments carry wrong claims; 3 planning files are lost and 1 is moot (see Smaller issues).
- 🟡 Backlog: 36 of 100 items open (`docs/BACKLOG_BRIEF.md` table, minus T9-72 done in `cf8cd93` and T2-21 done in `fd32803`).
- 🟡 Update system: latent. Runtime "1.0.0" on builds 81–112 with forced reload, but zero channels today, so no delivery path exists. Becomes 🔴 the moment a channel is created without fixing the pin.
- 🔴 Account deletion: server keeps `events` rows (`supabase/functions/delete-account/index.ts:84-117` deletes 5 stores plus Clerk, never `events`); phone keeps kid names, held outbox files, and 5 other keys (`lib/accountLifecycle.ts:15-23` purges 7 keys).
- 🔴 Score: 2 of 30 labeled face-on swings in the repo (`scripts/validate-phase-rules.ts:36-73`); database label count UNVERIFIED (Supabase query on `swing_debug ? 'operator_labels'`).
- 🔴 Users: no tester count, feedback, revenue, or crash data anywhere in the repo (see Users).
- 🔴 Real-phone testing: builds 102–110 ran on a phone from 2026-07-18 to 2026-08-03; the device-finding commits are `b4d48f1` 07-18, `c7c8227` 07-19, `715cf70` 07-22, `ad3f737` 07-23, `3cdded1`, `da64ff5`, `69fb76e` 08-03. Nothing since 08-03. Build 112 and later never ran on a phone. N1 runtime (app runs without the removed pose plugins, `12eca28` 07-07) is proven by those sessions.

## What the app does

- Records a 4-second clip at 1920×1080, 240 fps, and analyzes every second frame on an 8.33 ms grid (`lib/cameraFormat.ts:8-11`, `lib/extractPoseFromVideo.ts:75-85`).
- Confirms a person is in the clip first, then extracts 133 body keypoints per frame with RTMW on CoreML (`lib/extractPoseFromVideo.ts:57-73`). Extraction took about 11 s median in July's timing instrumentation (`ec9fcf1`); not re-measured since.
- Detects swing start, takeaway, top, impact, and finish. Downswing is not detected; it is set at 35% of the way from top to impact (`packages/domain/swing/phaseDetectionFaceOn.ts:959`).
- Scores tempo only. Nine bands; a backswing÷downswing ratio of 2.0–4.3 scores 100 (`packages/domain/swing/scoring.ts:20-66`; `:107` reads only tempo). Users see "Perfect swing speed!" for that band (`packages/domain/swing/tempoDisplay.ts:22-33`). Angles never change the score.
- Saves through an iPhone-only durable queue (`lib/outbox.ts:1280`). Signed-out swings are held and saved at sign-in (`lib/retroPersistHeldSwings.ts`). Putts go to the same table as `analysis_version='putt-v1'` and are discarded when signed out (`lib/persistPutt.ts:9-13`).

## Score accuracy

- The detector plan is `docs/FACE_ON_FIRST_LINE_PLAN.md`, status DRAFT 2026-07-02 (`:3`), seven workstreams A–G (`:44-115`). Step 1 is the replay harness G (`:119`), which does not exist as specified: `scripts/replayCorpusDigest.ts:1-13` diffs against a saved baseline, not against capture-time values or human labels.
- Corpus needed: 30+ normal face-on swings, right- and left-handed, 120 fps, 2+ lighting conditions, each with a human top and impact label (`:95-99`).
- Corpus in the repo: 6 entries in `scripts/validate-phase-rules.ts:36-73`; 4 are DTL with swing-start only, 2 are face-on, of which 1 has a top label and 2 have an impact label. The file header `:3` says "8 swings"; the array holds 6.
- Exit targets: impact within ±2 frames on ≥90% (`:52-54`), top within ±3 frames on ≥90% (`:62`), tempo shown on ≥95% with ratio error ≤0.3 (`:72-73`).
- Workstream A step 1 may already be done: nearest-anchor crossing selection shipped in `9dbd9af` (2026-06-25), `packages/domain/swing/faceOnImpactConsensus.ts:181-182,376-377`. Operator's call.
- The camera-angle stopgap sends nearly every capture to the face-on detector (`packages/domain/swing/cameraAngle.ts:31-37`, boundary 0.175, dated 2026-06-07).

## Code map

- `app/`: screens (Expo Router).
- `packages/domain/`: swing and putting math, no UI or native imports.
- `lib/`: saving, outbox queue, swing limit, event bus.
- `native-assets/ios/`: the iPhone engine. `ios/` is generated and gitignored (`.gitignore:45`); never edit it as source.
- `modules/` + `plugins/`: the glue between engine and app (`plugins/withHoneyNative.js`).
- `supabase/`: 20 migrations plus 2 edge functions (`ls supabase/migrations | wc -l` → 20 after `e52f72e`).
- `scripts/`: hand-run tools. `docs/`: notes.

Unreachable or unused in a shipped build (`app/_layout.tsx:63-72,82-86` override every deep link; `app/(tabs)/_layout.tsx:28` hides the grip tab):

- Grip area: `app/(tabs)/grip.tsx` and `app/grip/*`. `grip_cloud` is written as null on every swing (`lib/persistSwing.ts:188`), so deleting the area touches `persistSwing.ts:22,118,188`.
- Clinic and IMU debug: `app/clinic/imu-debug.tsx`, no inbound route.
- Watch: `targets/watch/expo-target.config.js.disabled`, off since 2026-07-01 (`61fc438`).
- Android: `android/` tracked, 32 files (`git ls-files android | wc -l`); outbox off (`lib/outbox.ts:1280`), no pose native.
- `HoneyGripBridge`: called at `modules/vision-camera-pose/src/index.ts:5-17`, no native implementation anywhere; `modules/vision-camera-pose/ios/GripClassifier.mlpackage` not bundled (`plugins/withHoneyNative.js:49`).
- `components/SkeletonOverlay.tsx` (no importers), `components/CameraGuidance.tsx` (setters at `app/(tabs)/record.tsx:107-108` never called), `lib/adapters/rtmHandAdapter.ts` (no importers), `getGripHistory` (test-only caller), `get_coach_by_code` RPC (no app caller), two dead branches in `lib/useSwingCapture.ts:194-205,294-304`.

## Public app risks (build 96)

- Update path: if a channel were created and an update published from today's main, a build that embeds that channel would receive label mode, putting, and PUTT TEST with no review. Outcome on my reading: putting fails to the no-swing screen, not a crash (`modules/vision-camera-pose/src/puttingTracker.ts:3` destructures an undefined native module without throwing; the first call throws inside the putt pipeline and is caught at `lib/captureProcessing.ts:606-608`). Startup unaffected; full swings survive because body-confirm falls open on a throw (`lib/extractPoseFromVideo.ts:57-73`). Extractor compatibility with the 24 changed lines in `native-assets/ios/HoneyRtmwOneShotPlugin.swift` since `c181ada`: UNVERIFIED (a test OTA to a dev build would settle it).
- Coach Mode in build 96 opens `/clinic/preflight` for coach accounts only (`settings.tsx:281-286` at `c181ada`), and that tree includes the two screens the 2026-07-02 readiness audit flagged as crash paths (`app/clinic/physical-check.tsx`, `retention.tsx`, removed from main in `b758584`). Whether they crash today: UNVERIFIED (a coach account on a phone running build 96).
- `events` rows survive account deletion (`delete-account/index.ts:84-117`).
- Privacy label is missing 3 categories (see Kids and privacy).
- `session_insight_shown` is saved though nothing is shown (`result.tsx:217,227,234-238` at `c181ada`; same on main at `app/analysis/result.tsx:606-618`).
- Events from build 96 still stamp `app_version` "1.9.4": at `c181ada`, `lib/eventBus.ts:215` hardcodes `APP_VERSION = '1.9.4'` (introduced `f3542ca` 2026-04-22). The fix to read expo-constants (`lib/appVersion.ts:10-11`, lazy-loaded at `lib/eventBus.ts:27-37`) landed in `bdd7458` on 2026-07-07, after build 96. The "1.10.0" value comes from the swing-row literal added in `176624e` (2026-06-02), fixed by the same commit. Version cohorts in `events` and `swings` before 07-07 are mislabeled, and the live App Store build keeps writing "1.9.4".

## Fix before the next App Store submit

- PUTT TEST shows to everyone (`app/(tabs)/settings.tsx:594-601`; no `__DEV__` in the file).
- Label mode lets any user overwrite their own score columns (`app/analysis/result.tsx:309-375`: `onSaveLabels` updates `score`, `tempo_ratio`, `backswing_ms`, `downswing_ms`, `honey_boom` at `:356-362`, then `merge_swing_debug` at `:372`).
- Any gate for PUTT TEST, label mode, and putting must be account-based (operator allowlist or a coaches-table style check like `lib/referralAttribution.ts:16-22`), NOT a dev flag: the operator's TestFlight production build must keep label mode to produce the 30-swing corpus.
- A temp diagnostic is in the engine (`native-assets/ios/HoneyRtmwOneShotPlugin.swift:62`).
- No legal links in Settings (`grep -ciE 'privacy|terms|openURL' app/(tabs)/settings.tsx` → 0); links exist only on the paywall (`app/paywall.tsx:188,192`).
- `PrivacyInfo.xcprivacy` missing (`docs/APP_STORE_READINESS.md:37`).

## Kids and privacy

- Collected: child's name and age tier (`app/onboarding.tsx:27-32`), handedness, videos (`lib/outbox.ts:283-322` upload), coach code; email via Clerk.
- No parent-consent logic: grep of app/, lib/, components/, docs/ for consent, parental, COPPA, under 13 returns zero. Parked; not legal advice.
- Declared label (operator, 2026-10-14): Name, Email Address, Photos or Videos, Other User Content, Fitness, Purchase History, Device ID, User ID; all App Functionality, linked to identity, no tracking. Privacy policy URL https://honeyswing.com/privacy.html. Non-policy label changes publish immediately without a new app version.
- `events` fields not covered by that label, mapped to Apple's category names (not legal advice): Product Interaction (`swing.recorded` and `session.started`, `lib/persistSwing.ts:374-388`, `lib/eventBus.ts:349-360`); Other Diagnostic Data (`error.captured`, `lib/persistSwing.ts:339-348`, `lib/persistPoseFull.ts:30-39`, `lib/outbox.ts:552`); Other Data Types (`ageTier`, `isLeftHanded`). Two runs classified `coachCode` differently (Identifier vs Other Data); the label action is unchanged either way. How Apple treats first-party telemetry as "collection": UNVERIFIED (Apple guidance).
- The only coach option is a real name, "Dave Donnellan" (`app/onboarding.tsx:25`).
- Hardcoded Supabase URL and anon key (`lib/supabase.ts:5-7`) and RevenueCat key (`lib/purchases.ts:10`) are public-by-design keys; owner accepted the anon-key exposure 2026-07-08 (`docs/BACKLOG_BRIEF.md:276-279`).

## Smaller issues

- `get_coach_by_code` is callable by anon (`docs/BACKLOG_BRIEF.md:188-194`, T3-27); no app caller exists.
- Swing limit counts putts and failed stub rows (`lib/swingLimit.ts:106-112`).
- No crash reporting (`docs/BACKLOG_BRIEF.md:212-218`), about 592 ungated console calls (`:220`), no CI (no `.github/`).
- Git loose ends: 2 stashes dated 2026-05-21 and 2026-05-01 (`git stash list`), 3 unmerged one-commit branches (`feat/result-view-modes`, `feat/z-depth-flip`, `feature/roi-crop`), 1 untracked script (`scripts/exportTransitionWindow.ts`).
- The Progress dashboard decision (2026-07-17) exists only in a memory file, not in `docs/`; `app/(tabs)/history.tsx:8` still shows "History".
- Wrong docs: `docs/SESSION_HANDOFF.md:7-14` (stacked branch, resolved), `:37` (46 files, now 69), `:61` (1.10.0/49); `docs/BACKLOG_BRIEF.md` and `docs/TODO_READABLE.md:3` cite a scorecard file that no longer exists; `docs/APP_STORE_READINESS.md:33` cites `paywall.tsx:159-163` (now `:188-193`); `CLAUDE.md` and `README.md` point at `ios/honeyswing/*.swift` (sources are `native-assets/ios/`); `docs/architecture/ARCHITECTURE_MAP.md` (57 suites, outbox 1,013 lines; now 69 and 1,328); `docs/putting-cv-test/README.md` (phases 2–4 unbuilt; they run in `lib/puttingPipeline.ts:46-117`); commit message `dd56327` (app.json build number as source of truth; `eas.json:4` is remote).
- Wrong code comments: `lib/extractPoseFromVideo.ts:78-82`, `packages/domain/swing/tempoAnalysis.ts:108-110`, `lib/swingStore.ts:9-11`, `lib/playerProfiles.ts:20`, `app/dev/putting-tracker-test.tsx:49-50`, `targets/watch/expo-target.config.js.disabled:3`, `scripts/validate-phase-rules.ts:3`.
- Lost planning files: the 35-item device checklist, the 100-item backlog spec, and the status scorecard are gone from `~/.claude/plans/` (3 of 3 cited files absent); a fourth (History layout plan) is moot since `69fb76e` shipped it.
- `docs/BACKLOG_BRIEF.md:47` (T3-25 row) should note `e52f72e`.

## Users

- April 2026: 4 auth users, 1 coach, 178 swings, 3 profiles (`clerk-migration/phase-0-audit.md:23-26`); "zero real users" (`clerk-migration/phase-1-setup.md:43`).
- July 2026: 5 `player_profiles` rows (`docs/BACKLOG_BRIEF.md:261`, live DB count 2026-07-16).
- TestFlight users exist, no count given (`docs/BACKLOG_BRIEF.md:218,585`).
- No feedback, revenue, subscriber, or crash data found in the repo (searched all non-vendored `*.md`, `*.ts`, `*.tsx`, `*.mjs`, `*.txt`, `*.json`, docs/, clerk-migration/, scripts/*.txt, and `git log --all` subjects).

## Tooling

- The Supabase MCP server failed to connect in every Claude Code session on 2026-10-14; database checks were run by the operator.
- EAS CLI works read-only from Claude Code (`eas build:list`, `update:list`, `channel:list`, `branch:list`, `build:view`, `update:view` all succeeded 2026-10-14).

## Done today (2026-10-14)

- Production `merge_swing_debug` verified against `pg_proc` (operator query).
- Repo migration aligned with production in `e52f72e`.
- Build 96 identified as `c181ada` and its contents checked at that commit (no PUTT TEST, no label mode, no putting, OTA reload present, account deletion identical to main).
- Privacy label gap of 3 categories found from the `events` table trace.
- EAS update, channel, and branch state checked: 12 updates on `clean-release`, zero channels, build 96 un-channeled.
- Tests re-run: 69 files, 68 passed, 1 failed.

## Decisions (6 open; none decided by the operator)

1. Goal for the next release. Options: fix and resubmit the App Store version; open external TestFlight to other families; stay household-only. Recommended by Claude chat: fix the App Store version.
2. T2-95 OTA policy (`docs/BACKLOG_BRIEF.md:172-178`). Options: `runtimeVersion` policy `fingerprint`; policy `appVersion`; keep the literal and never create a channel. Also unblocks T7-100 (`:276-279`). Recommended by Claude chat: fingerprint.
3. T7-62 Apple Watch (`:252-258`). Options: delete (`targets/watch/`, `plugins/withHoneyNative.js:43-44,54`, `lib/useWatchImuCapture.ts`); finish; keep parked. Delete also removes the watch handoff test from the phone day. Recommended by Claude chat: delete.
4. Label mode access. Options: operator-only via account gate; all users (status quo); remove. Recommended by Claude chat: operator-only.
5. `events` rows on account deletion. Options: delete the user's rows in `delete-account/index.ts`; keep and document. Recommended by Claude chat: delete.
6. Putting in 1.10.5. Options: hide behind the same account gate; ship publicly (constants tuned on 2 clips, signed-out putts discarded); leave out. Recommended by Claude chat: hide behind the account gate.

## Plan (effort figures are Claude Code estimates with no source)

1. Add the 3 missing privacy categories in App Store Connect (minutes, no code; publishes immediately per operator).
2. Operator makes the 6 decisions.
3. Fix `CLAUDE.md` native path before any native edit.
4. One edit each, each verified (about 1 day): runtime pin first; one account-based gate for PUTT TEST, label mode, and putting; `events` deletion; Settings legal links; `PrivacyInfo.xcprivacy`; remove the temp diagnostic. Rule throughout: do not create any channel and do not run `eas update` until a new binary with a fixed runtime policy ships.
5. Rebuild the lost planning files into `docs/`.
6. Build 1.10.5 and run the phone test day (about 2 hours): Clerk sign-in smoke, the 35-item checklist, build 112+ content, and the kids for the guide-size tuning (`docs/BACKLOG_BRIEF.md:366-368`).
7. Submit 1.10.5.
8. Then the detector corpus: 30 labeled swings plus the replay harness.
9. Commit this report; add the `e52f72e` note to `docs/BACKLOG_BRIEF.md:47` in a separate change.

## UNVERIFIED (10)

1. Operator phone's exact build number (100–112): TestFlight app.
2. App Store downloads and tester count: App Store Connect Analytics.
3. Database swing count and operator-label count: Supabase query.
4. How Apple treats first-party `events` telemetry for the privacy label: Apple guidance.
5. Stash contents (2026-05-21, 2026-05-01): `git stash show -p`.
6. Whether pushing to GitHub auto-runs migrations: Supabase GitHub integration settings.
7. Effort estimates: the backlog cards' EFFORT lines.
8. Whether the build-96 Coach Mode screens crash today: a coach account on a phone running build 96.
9. Whether a channel existed in May 2026, whether any of the 12 May updates reached a device, and whether more than 12 updates exist: EAS dashboard update history.
10. Whether an un-channeled build can be served an update, and extractor OTA compatibility (24 changed Swift lines): Expo EAS Update docs plus a test OTA to a dev build.
