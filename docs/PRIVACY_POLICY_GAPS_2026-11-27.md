# Privacy policy gaps — 2026-11-27

Read-only comparison of the two live privacy policy pages against what the app code does. Not legal advice. Policies are paraphrased. Code state: `main` at `015cae1`, before the Settings legal links change.

## The two pages

| Name | URL | Date on page | Used by |
|---|---|---|---|
| OLD | https://honeyswing.com/privacy.html | Effective March 26, 2026 | App Store Connect (operator-reported) |
| NEW | https://honeyswing.com/privacy | Last updated May 1, 2026 | `app/paywall.tsx:192` |

Both pages returned HTTP 200 on 2026-11-27.

Abbreviations: `schema.sql` = `supabase/migrations/20260417055038_remote_schema.sql`; `clerk.sql` = `supabase/migrations/20260417061320_phase_4_5_clerk_user_ids.sql`; `coach.sql` = `supabase/migrations/20260705020334_coach_pivot_player_profiles_and_attribution_grants.sql`; `del-fn` = `supabase/functions/delete-account/index.ts`; `grip-fn` = `supabase/functions/classify-grip/index.ts`.

"App" cells describe repo code. Whether deployed edge functions and live database policies match the repo is UNVERIFIED (see item c).

## Comparison table

| # | Topic | OLD says | NEW says | App actually does | OLD | NEW |
|---|---|---|---|---|---|---|
| 1 | Audience | For junior golfers; many users are children. | For juniors under 13; parent-facing, parent owns the account. | Onboarding offers four age tiers including Teen (13-17) and Adult (18+) (`app/onboarding.tsx:27-32`). Onboarding copy addresses the player (`app/onboarding.tsx:104`). | MATCH | MISMATCH |
| 2 | Account creation and parental consent | Parents create accounts through an external signup process requiring consent; children cannot create accounts in the app. | Creation requires parental consent; the creator confirms being 18+; children cannot create accounts in the app. | Accounts are created inside the app: `signIn.create({ identifier, signUpIfMissing: true })` (`app/signin.tsx:37-40`), then `signUp.create({ transfer: true })` and `signUp.finalize()` (`app/signin.tsx:80-93`). Screen copy offers a free account by email (`app/signin.tsx:207-210`). Onboarding has no consent or age-confirmation step (`app/onboarding.tsx:42-86`). A grep of `app lib components packages` for consent, parental, guardian, COPPA, "under 13", "at least 18" returned zero hits. | MISMATCH | MISMATCH |
| 3 | Sign-in method | Email magic link; no passwords stored. | Same. | Clerk emailed 6-digit code: `signIn.emailCode.sendCode()` (`app/signin.tsx:46`), `verifyCode` (`app/signin.tsx:73`), copy at `app/signin.tsx:150`. No password or social sign-in: Clerk imports are only `useSignIn, useSignUp` (`app/signin.tsx:13`), `ClerkProvider` (`app/_layout.tsx:6`), `useUser, useAuth` (`app/(tabs)/settings.tsx:15`). The no-password part matches; the method is a code, not a link. | MISMATCH | MISMATCH |
| 4a | Email | Collected for sign-in. | Collected (parent/guardian). | Typed into Clerk sign-in (`app/signin.tsx:38`), shown in Settings (`app/(tabs)/settings.tsx:240`). `profiles` has no email column (`schema.sql:3118-3129`). | MATCH | MATCH |
| 4b | Display name | Collected. | Collected. | `display_name` upserted to `profiles` (`app/onboarding.tsx:58-67`). | MATCH | MATCH |
| 4c | Child names / player profiles | Not listed. | Not listed (only one display name). | Multiple per-child profiles stored on the phone (`lib/playerProfiles.ts:24,44`) and synced to `player_profiles` with `display_name` per child (`lib/playerProfilesSyncCore.ts:24-27`). | MISMATCH | MISMATCH |
| 4d | Age tier | Not listed. | Not listed. | Synced as `age_tier` (`lib/playerProfilesSyncCore.ts:27`), written into each swing row (`lib/persistSwing.ts:167`), included in the `swing.recorded` event (`lib/eventBus.ts:55`). | MISMATCH | MISMATCH |
| 4e | Handedness | Collected. | Collected. | `is_left_handed` (`app/onboarding.tsx:62`; `lib/playerProfilesSyncCore.ts:26`). | MATCH | MATCH |
| 4f | Coach link | Coach name collected. | Coach referral connection recorded. | `coach_name` on profile (`app/onboarding.tsx:61`), `referral_coach_id` (`lib/referralAttribution.ts:126-127`), `coach_name` on each swing (`lib/persistSwing.ts:155`). | MATCH | MATCH |
| 4g | Swing videos | Videos may be uploaded, stored privately, accessible only to the account holder. | No raw video is collected; video stays on the device. | Video is uploaded to the `swing-videos` bucket (`lib/outbox.ts:284-290`) and the path saved on the swing (`lib/outbox.ts:293-299`). The repo defines a policy letting a linked coach read those objects (`coach.sql:55-66`). OLD's upload statement matches; its access statement does not. | MISMATCH | MISMATCH |
| 4h | Scores and metrics | Collected. | Collected. | `score`, `tempo`, `backswing_ms`, `downswing_ms`, `tempo_ratio` (`lib/persistSwing.ts:137-149`). | MATCH | MATCH |
| 4i | Pose data | Not listed. | Pose landmarks listed. | `motion_frames` (`lib/persistSwing.ts:132`) and `pose_full` (`lib/outbox.ts:315`). | MISMATCH | MATCH |
| 4j | Usage events | See row 5. | See row 5. | See row 5. | n/a | n/a |
| 4k | Error reports | Not listed. | App version and device model, for debugging and crash reporting. | `error.captured` events carry scope, message, optional stack and context (`lib/eventBus.ts:108-113`), emitted at `lib/persistSwing.ts:314`, `lib/persistPoseFull.ts:30`, `lib/outbox.ts:202`. Rows carry `app_version` (`lib/eventBus.ts:157-165`). No device-model read found: no `expo-device` or `expo-application` in `package.json` dependencies. | MISMATCH | MATCH (device model not found in JS code) |
| 4l | Device identifiers | Not mentioned. | No advertising identifiers. | No JS code reads a device identifier (same package check as 4k). What the RevenueCat and Clerk SDKs collect internally cannot be read from this repo. The published label declares Device ID (`docs/HEALTH_REPORT_2026-10-14.md:108`). | UNVERIFIED | UNVERIFIED |
| 4m | Purchase data | Not listed. | Subscription status via RevenueCat; no card details. | `Purchases.configure` (`lib/purchases.ts:18`), `Purchases.logIn(userId)` with the Clerk user id (`lib/purchases.ts:33`), cached status (`lib/purchases.ts:49-51`). | MISMATCH | MATCH |
| 5 | Analytics / tracking | No analytics or tracking tools are used. | No third-party analytics on child accounts; no A/B tests on individual children. | First-party telemetry: `swing.recorded` (`lib/persistSwing.ts:349`) with score, tempo, coach code, handedness, age tier (`lib/eventBus.ts:43-57`), and `session.started` (`lib/eventBus.ts:349-360`), upserted to the Supabase `events` table (`lib/eventBus.ts:200-206`) with `user_id`, `session_id`, `app_version` (`lib/eventBus.ts:157-165`). No third-party analytics SDK in `package.json` dependencies. The published label (operator-reported: 11 types, Product Interaction used for Analytics) declares an Analytics purpose. | MISMATCH | MATCH |
| 6 | Third parties | Names Supabase only; says data is not shared with third parties. | Names Supabase (storage and authentication), RevenueCat (status only), Anthropic (hand landmark coordinates only, no images). On-device AI described as MediaPipe. | Clerk handles authentication (`app/signin.tsx:13`; `app/_layout.tsx:6-7`; `del-fn:112`) and is named by neither policy. RevenueCat receives the Clerk user id (`lib/purchases.ts:33`). The grip check sends a base64 photo to the edge function (`lib/classifyGrip.ts:64-68`), which forwards the image to `api.anthropic.com` (`grip-fn:329-348`, `grip-fn:474`). Expo update server is configured (`app.json:74-75`, `expo-updates` in `package.json`). Swing pose comes from RTMW types, not MediaPipe (`lib/persistPoseFull.ts:2`). | MISMATCH | MISMATCH |
| 7a | Deletion: server-side account data | Settings → Delete Account; immediate; removes profile, swing data, recordings. | Same path; profile, swing data, pose, grip, history deleted; coach access severed. | Settings confirm dialog calls `deleteAccountAndPurgeLocal` (`app/(tabs)/settings.tsx:184-196`), which calls the function (`lib/supabase.ts:51-86`). The function removes `swing-videos` and `grip-photos` objects (`del-fn:84-85`), then `grip_analyses` (`del-fn:87-90`), `swings` (`del-fn:93-96`), `profiles` (`del-fn:99-102`), `events` (`del-fn:105-108`), then the Clerk user (`del-fn:112-118`). `player_profiles` rows go by cascade from `profiles` (`coach.sql:7`). Steps are sequential, not atomic; a mid-way failure returns 500 after earlier deletes (`del-fn:141-144`). | MATCH | MATCH |
| 7b | Deletion: `coaches` row | All associated data removed. | Account profile permanently removed. | The function has no delete on `coaches` (`del-fn:83-125`). A coach row holds name and email (`schema.sql:3071-3079`) and is keyed by `auth_user_id` with no foreign key to cascade (`clerk.sql:41`). Applies only to accounts that are coaches. | MISMATCH | MISMATCH |
| 7c | Deletion: phone-side leftovers | All associated data removed. | All swing data permanently deleted. | Seven keys are purged (`lib/accountLifecycle.ts:15-23`). Not purged: `localSwingCount`, `todaysFocus`, `eventQueue`, `playerProfiles`, `profileIdAdoptions` (`lib/storageKeys.ts:14-22`). `playerProfiles` holds the children's names (`lib/playerProfiles.ts:24,44`). Pending video and pose files under `documentDirectory/outbox/` (`lib/outbox.ts:8,344`) are purged only per swing (`lib/outbox.ts:980`), not on account delete (`lib/accountLifecycle.ts:31-35`). | MISMATCH | MISMATCH |
| 8 | Retention | Kept only while the account is active; removed on deletion. | Same; aggregated statistics already in models are kept. | No scheduled purge or expiry found in the post-baseline migrations, edge functions or `lib/` (grep for cron, retention, expire, ttl). Data persists until the delete in row 7a. No code in the repo builds aggregated model statistics from user rows. Subject to rows 7b and 7c. | MATCH | MATCH |
| 9 | Contact and date | hello@honeyswing.com; effective March 26, 2026. | hello@honeyswing.com; last updated May 1, 2026. | The app shows no contact email or policy date. The only policy and terms URLs in app code are `app/paywall.tsx:188,192`. | n/a | n/a |

Note, 2026-12-07 (row 7c; the table above is left as written at `015cae1`): commit `83a2ae6` changes what account deletion removes from the phone.

- Now cleared, after the server delete succeeds: all twelve AsyncStorage keys, including `localSwingCount`, `todaysFocus`, `eventQueue`, `playerProfiles` (children's names) and `profileIdAdoptions` (`lib/accountLifecycle.ts:19-32`); the in-memory current swing and putt; the event queue in memory and on disk (`lib/eventBus.ts:529`); every file under `documentDirectory/outbox/`, meaning pending video and pose, held signed-out swings and the dead-letter ledger (`lib/outbox.ts:994-1010`). Step order and failure isolation: `lib/accountLifecycle.ts:46-62`.
- Still left on the phone: the original camera recording at `video.path` (never deleted by JS, `lib/captureProcessing.ts:157,168`; directory UNVERIFIED); dev and debug files (`documentDirectory/imu-debug/`, `documentDirectory/putting-cv-test/`, `cacheDirectory/putting-cv-*.mov`, `cacheDirectory/convert-putt-*.mov`); the in-memory grip photo reference and session statistics until they expire or the app restarts; whatever the Clerk and RevenueCat SDKs keep after sign-out (UNVERIFIED).
- Still open: nothing is cleared if `signOut()` throws or the app is killed after the server delete (`lib/supabase.ts:86`; `lib/accountLifecycle.ts:69-72`); these stores carry no owner, so the purge also removes another account's unsent data on a shared phone; an upload in flight can leave one video object on the server (`lib/outbox.ts:576-591`). Not tested on a device; checks are test batch item 5 in `docs/HEALTH_REPORT_2026-10-14.md` section G.

## a. Which URL each surface uses

| Surface | Privacy | Terms |
|---|---|---|
| `app/paywall.tsx:192` / `:188` | https://honeyswing.com/privacy (NEW) | https://honeyswing.com/terms |
| App Store Connect (operator-reported; recorded at `docs/HEALTH_REPORT_2026-10-14.md:108`) | https://honeyswing.com/privacy.html (OLD) | not recorded in repo |
| Settings screen at `015cae1` | none | none |

Other `honeyswing.com` hits in the repo are not policy links: `app.json:47`, `supabase/functions/delete-account/index.ts:8`, `phase-3-artifact.md:81`, `clerk-migration/phase-0-audit.md:103`, `docs/PHASE_0_AUDIT.md:79`, `docs/revenuecat/audit.md:324,844`, `HoneySwing_Master_Context_V17_2.md:82,129,274,284,570,572,582,585`.

`https://honeyswing.com/terms` returned 200 with the title "Terms of Service"; `https://honeyswing.com/terms.html` returned 404 (2026-11-27).

## b. MISMATCH counts

- OLD: 12 rows (2, 3, 4c, 4d, 4g, 4i, 4k, 4m, 5, 6, 7b, 7c).
- NEW: 9 rows (1, 2, 3, 4c, 4d, 4g, 6, 7b, 7c).
- Not counted: 4l (UNVERIFIED for both), 4j and 9 (n/a).

## c. UNVERIFIED

| Claim | Policy | What would settle it |
|---|---|---|
| An external signup process with parental consent exists | OLD | The operator showing the external flow or the Clerk dashboard sign-up settings. The repo has only the in-app path. |
| Deployed `delete-account` and `classify-grip` match the repo | both | Comparing deployed function source with the repo. |
| Live database and storage policies match the migrations (including the coach video read policy) | both | A read of live policies on `storage.objects`, `swings`, `player_profiles`. |
| Grip photos are actually stored. The function looks the user up with `supabase.auth.getUser(token)` (`grip-fn:431-439`) while the app sends a Clerk token, so the upload branch (`grip-fn:447-454`) may never run. | NEW | Object count in the `grip-photos` bucket and row count in `grip_analyses`. |
| Encrypted storage; each user can only access their own data | both | Supabase project settings and the live policy list. Linked coaches have read policies in `coach.sql:26-66`. |
| Third parties do not use child data for their own purposes; agreements bind them | NEW | The vendor contracts and terms. |
| Each coach accepts a separate Coach Agreement | NEW | The signed agreements. No acceptance step exists in the repo. |
| RevenueCat receives no child personal information; what the RevenueCat and Clerk SDKs collect on the device | NEW, label | Vendor SDK documentation and the RevenueCat dashboard customer record. |
| RevenueCat and Anthropic records are removed on deletion | both | Vendor dashboards. `del-fn` calls only Supabase and Clerk. |
| Clerk fully erases the email after the user delete | both | Clerk's retention terms. |
| 72-hour breach notice, 30-day change notice, Massachusetts safeguards | NEW | Operational procedures; nothing in the repo. |
| hello@honeyswing.com is monitored; review requests are answered | both | A test email. |
| No location data, no ads | both | No location or ad package in `package.json` dependencies; `app.json:50-51` requests only camera and motion. Native SDK behaviour was not inspected. |
| Coach access can be revoked in Settings | NEW | Device check. Code exists: `unlinkCoach` nulls `referral_coach_id` (`lib/referralAttribution.ts:142-143`; `app/(tabs)/settings.tsx:100-110`); `swings.coach_name` already written is not cleared by it. |

## Operator tasks

1. Correct the policy text.
2. Make both addresses serve the same page.
3. Decide how sign-up handles children and consent with legal advice.

## Code follow-ups (not done)

Line numbers in this section are after the Settings legal links change; the rest of this file cites `015cae1`.

- The two legal URLs are written in both `app/paywall.tsx:188,192` and `app/(tabs)/settings.tsx:559,563` (move to one shared constant when the paywall is next touched and device-tested).
- `Linking.openURL` has no error handling on either screen (`app/paywall.tsx:188,192`; `app/(tabs)/settings.tsx:559,563`).
- The label says "Terms of Use" (`app/paywall.tsx:189`; `app/(tabs)/settings.tsx:560`) while the page at https://honeyswing.com/terms says "Terms of Service".
- Settings has no support or contact link (`app/(tabs)/settings.tsx:558-566` holds only the two legal links; asked for at `docs/APP_STORE_READINESS.md:38`).
- The `coaches` row survives account deletion (`supabase/functions/delete-account/index.ts:83-125` has no delete on `coaches`).
- Phone-side leftovers survive account deletion (`lib/accountLifecycle.ts:15-23` purges seven keys; `lib/storageKeys.ts:14-22` lists the five that stay; outbox files per `lib/outbox.ts:344`).
