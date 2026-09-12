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

## 18. Part 2B — Reconciliation and Failure Recovery

Part 2B added deterministic, database-free recovery simulations while preserving the Part 2A restriction against contacting the unclassified remote Supabase project.

- Two-tab simulation: PASS. A stale local snapshot hydrates from newer durable mastery, duplicate attempt UUIDs collapse to one history row, and evidence remains at the durable value.
- Pending-write reconciliation: PASS. A newer queued mastery and attempt remain canonical when the fetched remote snapshot is older.
- Offline retry: PASS. A failed RPC leaves one outbox entry; the next flush persists it once, removes it locally, and later flushes issue no write.
- Non-blocking behavior: PASS. Selection completes and returns a queued decision while the remote RPC fails.
- Shared hydration: PASS. Reading and Writing use the same hydration implementation for mastery, recent attempts, pending outbox data, and selector/confusion history.
- Ownership: PASS locally. Every flush re-resolves the active auth session, rejects a caller-selected foreign queue, and rejects tampered queued owners. The replacement RPC accepts no student-ID parameter and derives ownership directly from `auth.uid()`.
- Diagnostics: development-only structured logging now covers auth identity, hydration/persistence status, outbox count, latest attempt, mastery state, and selector reason.

## 19. Part 2B Environment Boundary

No local or explicitly labelled staging Supabase environment was available. Docker was installed but its daemon was not running, no Supabase CLI or `supabase/config.toml` existed, and the only application fallback was an unclassified remote project. No remote request or migration was made.

## 20. Part 2B Remaining Blockers

- Apply the migration to a safe local/staging project and repeat the two-account RLS suite.
- Run real two-tab, refresh, and logout/login restoration checks against that environment.
- Confirm additive migration compatibility with the target schema.
- Consider a future server-authoritative mastery replay model for genuinely concurrent cross-device attempts calculated from stale mastery bases.

## 21. Part 2B Merge Recommendation

**YES WITH CONDITIONS.** Local recovery, reconciliation, ownership, and non-blocking failure behavior are hardened and automated. Final merge approval remains conditional on authenticated local/staging database verification.

## 22. Final Live Verification — Project Classification

**UNKNOWN.** The application contains one unlabelled remote Supabase fallback URL and publishable key. No repository marker, environment name, linked Supabase CLI project, management credential, or project metadata identifies it as development or staging. It was therefore treated as potentially production.

Anonymous read-only schema discovery could not establish remote object visibility. Because authenticated-only PostgREST objects may also be hidden from the anonymous schema, absence there would not have proven that the migration was absent. Remote migration status remains **UNVERIFIED**.

## 23. Final Live Verification — RPC Hardening

**STATIC VERIFIED; LIVE DATABASE NOT VERIFIED.** Migration `202609100001_adaptive_engine_rpc_hardening.sql` drops the old client-projection overload and creates a raw-attempt-only replacement. The database derives ownership from `auth.uid()` and derives mastery deltas, counters, confidence, timestamps, writing quality adjustments, reading speed adjustments, and the two authored remediation skills. The replacement validates outcome/success/assistance consistency, restricts activity types and remediation IDs/pairs, and preserves UUID idempotency.

The browser client no longer sends mastery score, attempt/evidence counters, confidence, mastery timestamps, or related-mastery projections to the RPC. These guarantees are covered by migration and client-contract tests, but the new migration was not applied remotely.

## 24. Final Verification Matrix

| Area                                           | Result          |
| ---------------------------------------------- | --------------- |
| Deterministic engine and attempt semantics     | STATIC VERIFIED |
| Shared Reading/Writing hydration               | STATIC VERIFIED |
| Reconciliation and two-tab model               | STATIC VERIFIED |
| Offline retry and duplicate suppression        | STATIC VERIFIED |
| Client ownership and tampered outbox rejection | STATIC VERIFIED |
| SQL RLS and ownership definition               | STATIC VERIFIED |
| RPC mastery-payload hardening                  | STATIC VERIFIED |
| Remote migration presence                      | NOT VERIFIED    |
| Authenticated Reading/Writing database writes  | NOT VERIFIED    |
| Live RLS isolation and spoof rejection         | NOT VERIFIED    |
| Real refresh/logout/login/two-tab recovery     | NOT VERIFIED    |

## 25. Final Merge Recommendation

**YES WITH CONDITIONS.** The local implementation is hardened and automated, but an approved development/staging Supabase run must apply both adaptive migrations and pass the authenticated two-user verification before unconditional merge approval.

## 26. Production Blocker Remediation — 2026-09-12

This section supersedes earlier claims that SQL had not been executed, the remote environment was unknown, or the old RPC would be dropped. The user confirmed project puxscqufuccztrwmibsk is production. This task made no production request or change.

LOCAL DATABASE VERIFIED:

- Strict missing/JSON-null metadata rejection, unknown remediation IDs and mismatched target rejection, invalid outcome/type/domain rejection.
- Both migration files execute in local PostgreSQL. An existing dependent view survives legacy RPC replacement, while calling the legacy interface fails closed. Missing legacy overload and repeat application succeed. Foreign ownership aborts before replacement.
- Active RPC derives ownership and mastery. Arbitrary metadata mastery values do not alter scoring. Synthetic authenticated-role tests verify own reads, denied direct mutations, and empty cross-user reads.
- Deterministic replay includes late/offline evidence, uses UUID ordering for equal timestamps, preserves latest event timestamps, and leaves technical/unmeasured/fallback score neutral.
- Native PostgreSQL 18.4 with two independent sessions verifies actual advisory-lock waiting for concurrent first attempts and duplicate retries. Both unique attempts count, duplicates count once. Repeatable-read transactions fail explicitly instead of using stale snapshots.

The lock is per student, deliberately broader than per skill so overlapping remediation pairs cannot race or deadlock with each other. No rows need to exist before the lock is acquired.

NOT VERIFIED: production catalog conflicts, backups, schema ownership/dependencies, real Supabase JWT/browser flows, production performance with long histories. Replay trusts stored historical evidence, so any pre-existing adaptive history must be audited before rollout. A fresh base-plus-hardening rollout must use a reviewed atomic transaction strategy to avoid exposing the intermediate legacy implementation.

Recommendation: READY FOR PRE-FLIGHT, not approval to apply production migrations. No deployment, merge, commit, or push occurred.

Final validation: 75/75 PASS (58 Vitest tests including 13 embedded PostgreSQL tests, 14 landing audio tests, and 3 native PostgreSQL concurrency tests). TypeScript PASS. Production build PASS. The native test cluster was stopped. Existing build/test warnings remain non-fatal.

## 27. Atomic Production Rollout Preparation

Prepared `supabase/production/202609120001_adaptive_engine_atomic.sql` and the paired guarded rollback. This replaces the historical two-step procedure for a fresh production installation; no insecure RPC or legacy compatibility overload is created by the atomic artifact. Both operations are single transactions with bounded lock waits and schema-operation serialization.

The forward artifact rejects pre-existing relation/index and RPC names without overwriting their data or definitions. The rollback requires empty tables, matching deployment markers/ownership, unchanged RPC source, expected index/policy inventory, and no custom triggers. RESTRICT preserves external dependencies; any failure rolls back earlier DDL. Existing-data, repeat-installation, dependency, altered-object and transaction-failure scenarios are covered by local PostgreSQL execution tests.

Authenticated production access remains blocked: no Supabase CLI or management/database credentials are configured, and the available dashboard browser redirects to sign-in. Production conflicts, RPC dependencies, role/default-privilege compatibility, and backups/PITR remain NOT VERIFIED. No production SQL, mutation, deployment, commit, merge or push occurred. The artifacts can be reviewed now; actual application remains NO-GO until production pre-flight completes.

Final local validation: 90/90 PASS (72 Vitest tests, 14 audio tests, 4 native PostgreSQL tests). The native suite now executes the atomic production forward file and verifies that a second session sees neither new tables nor RPC before COMMIT and exactly the final 12-argument RPC afterward. TypeScript PASS; production build PASS. Both forward and guarded rollback are READY as local artifacts; production authorization/readiness remains NO-GO pending authenticated catalog and backup review.
