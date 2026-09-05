# Adaptive Engine V1 Live Verification Report

## 1. Existing Engine Status

The existing shared adaptive engine was healthy before remediation work began. Its 22 tests passed, TypeScript passed, and the client/SSR production build passed. Reading and Writing already emitted typed attempts, calculated mastery, selected deterministic next activities, and queued writes without blocking the learner.

## 2. Migration Review

`202609030001_adaptive_engine_v1.sql` is additive and contains no drop, delete, destructive backfill, or legacy-table alteration. It enables RLS on both new tables, limits reads to `student_id = auth.uid()`, revokes direct mutations, and checks `auth.uid()` inside a fixed-search-path security-definer RPC.

Attempt UUID insertion uses `on conflict (id) do nothing`; the RPC returns before any mastery update for a duplicate ID. The remediation extension accepts at most two related mastery records, requires their domain to match the attempt, and writes them in the same transaction after identity validation. No service-role credential is present in client code.

Live table-name compatibility could not be proven without querying a remote schema. The additive `if not exists` guards prevent replacement but cannot prove that an existing table with the same name has the expected shape.

## 3. Migration Environment Used

- Local: source review and automated contract tests only; no local Supabase migration was applied.
- Staging: not available or explicitly identified.
- Production: NO. The database was not contacted or changed.

The repository exposes only one unlabelled fallback Supabase project and provides no staging marker or test student credentials. It was treated as potentially production, so remote migration and authenticated write tests were intentionally stopped.

## 4. Reading Live Test

UNVERIFIED against remote persistence. The existing Reading attempt mappings remain covered locally for first success, retry success, mismatch/fallback, and technical STT failure. The new data-driven discrimination UI is integrated into the existing route without replacing microphone, matching, playback, retry, completion, or static Next behavior.

## 5. Writing Live Test

UNVERIFIED against remote persistence. Existing automated coverage confirms unified success, retry, failure, fallback, containment, coverage, stroke count, attempt number, and demonstration metadata. No Writing UI or canvas code was changed by this remediation task.

## 6. Persistence Results

Local contract tests PASS:

- duplicate attempt IDs return before mastery mutation;
- RLS and RPC ownership checks require the authenticated student;
- newest mastery wins during hydration-equivalent reconciliation;
- technical failure remains mastery-neutral;
- related discrimination mastery is included in the transactional RPC payload.

Actual Supabase insertion and hydration remain UNVERIFIED pending staging.

## 7. Reload/Login Results

Automated reload-equivalent reconciliation PASS. Real refresh, logout/login, and two-tab tests are UNVERIFIED because no safe authenticated staging account was available.

## 8. Confusion Detection Results

PASS. One mistake does not trigger a signal. Two matching observations for b/d, b/p, or m/n select the corresponding remediation. Unregistered wrong-answer pairs do not produce a false confusion. Existing uppercase observations are normalized to the requested lowercase remediation pair.

## 9. Remediation Activities Added

Six definitions were added in one reusable registry:

- b/d: prompt once for b and once for d;
- b/p: prompt once for b and once for p;
- m/n: prompt once for m and once for n.

The child sees two large lowercase choices with supportive feedback and no red-X state. Variations alternate deterministically. A success contributes +2 to both related lowercase mastery records; an incorrect choice contributes -1. Three successes exit remediation. Five attempts without three successes force stable progression, preventing a trap.

## 10. Files Created

- `src/modules/adaptive/discrimination.ts`
- `src/modules/adaptive/reconciliation.ts`
- `src/modules/adaptive/remediation.test.ts`
- `src/modules/adaptive/persistence.test.ts`
- `src/modules/reading/components/DiscriminationCard.tsx`
- `ADAPTIVE_ENGINE_V1_LIVE_VERIFICATION_REPORT.md`

## 11. Files Modified

- `src/modules/adaptive/attempts.ts`
- `src/modules/adaptive/confusion.ts`
- `src/modules/adaptive/constants.ts`
- `src/modules/adaptive/debug.ts`
- `src/modules/adaptive/index.ts`
- `src/modules/adaptive/selector.ts`
- `src/modules/adaptive/selector.test.ts`
- `src/modules/adaptive/service.ts`
- `src/modules/adaptive/storage.ts`
- `src/modules/adaptive/types.ts`
- `src/routes/reading.tsx`
- `supabase/migrations/202609030001_adaptive_engine_v1.sql`
- `docs/ADAPTIVE_ENGINE_V1.md`

## 12. Database Changes

No database changes were applied. The unapplied migration source was extended so one attempt can atomically upsert the second related mastery row required by discrimination. Production was not touched.

## 13. Tests Added

Thirteen tests were added for migration persistence contracts, hydration reconciliation, confusion thresholds and pair routing, false-positive prevention, deterministic variation, conservative multi-skill mastery, successful exit, failed-attempt escape, and missing-content fallback.

## 14. Tests Passed

- Baseline adaptive suite before changes: 22/22 PASS.
- Final adaptive suite: 35/35 PASS.
- TypeScript (`tsc --noEmit`): PASS.
- Production client and SSR build: PASS.

The build retained pre-existing nonfatal warnings about the redundant `vite-tsconfig-paths` plugin, `NODE_ENV=production` in `.env`, and large chunks.

## 15. Known Issues

- No safe staging Supabase project or test account is configured.
- Remote migration application, authenticated writes, and database row inspection are unverified.
- Refresh, logout/login, and two-tab behavior are unverified against remote state.
- Live schema name compatibility must be checked on staging.
- The normal Reading curriculum remains uppercase; only the minimum requested lowercase remediation content was added.

## 16. Remaining Adaptive Engine Gaps

- Apply and verify the migration in an explicitly identified staging project.
- Run real authenticated Reading and Writing attempts and inspect stored rows.
- Verify remote restoration after refresh and logout/login.
- Exercise two-tab reconciliation and document any same-timestamp edge case.
- Conduct educational review and learner testing before tuning thresholds or expanding lowercase content.

## 17. Is Adaptive Engine V1 Ready to Merge?

YES WITH CONDITIONS

The deterministic engine and first remediation activities are locally implemented and tested, and no existing Reading/Writing behavior was intentionally replaced. Merge should wait for a staging migration plus authenticated Reading, Writing, reload/login, and persistence verification. Production migration remains out of scope.
