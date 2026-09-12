# Adaptive Engine V1

> Chapter 3 extends the same engine with structured Reading and Writing activity registries and session planning. See [CHAPTER_3_LITERACY_SYSTEMS.md](./CHAPTER_3_LITERACY_SYSTEMS.md). No separate domain-specific adaptive engine or mastery store is introduced.

> Chapter 2 adds a read-only Child Mastery Model above this engine. See
> [CHILD_MASTERY_MODEL.md](./CHILD_MASTERY_MODEL.md). Adaptive Engine V1 remains
> the source of durable attempts, skill mastery, selection, and persistence;
> the child model derives higher-level concepts, domains, signals, and history.

## Purpose

Adaptive Engine V1 is Edurance's shared learning-intelligence layer. Reading and Writing now describe what happened using one attempt contract. The engine updates item-level mastery and gives the activity an explainable next-item decision. No LLM participates in scoring or selection.

The child experience remains forgiving. An activity can finish even when a child needs help or a provider fails, but completion is no longer treated as proof of mastery.

## Architecture

```text
Reading / Writing
  → typed LearningAttempt
  → deterministic mastery update
  → local history + mastery + durable outbox
  → confusion and prerequisite checks
  → deterministic selector
  → next activity (static order if adaptive processing is unavailable)
```

Pure logic lives in `src/modules/adaptive`. `service.ts` is the only persistence orchestrator. Reading and Writing retain their existing UI, matching, recording, canvas, and progress-completion code.

## Skill model

Canonical IDs are stable, domain-prefixed, and independent of UI labels:

- `reading.letter.uppercase.A`
- `reading.number.5`
- `reading.word.cvc.cat`
- `writing.letter.uppercase.A`
- `writing.number.5`

The standard datasets have uppercase letters, numbers, and Reading CVC words. The only lowercase IDs currently emitted are the six focused discrimination activities for b/d, b/p, and m/n; this intentionally does not create a full lowercase curriculum.

Mastery is stored only for item skills. Broader groups such as `reading.letter.uppercase` are computed with `summarizeMasteryGroup`; summary rows are not duplicated in the database.

## Attempt model

Every attempt has identity, student, canonical skill, domain, activity type, start/end time, response time, success, attempt number, assistance, outcome, and typed domain metadata.

Reading metadata contains expected text, transcript, match type, provider, optional confused-with skill, and technical failure reason. Writing metadata keeps containment, coverage, stroke count, and demonstration use. A typed Math metadata branch is reserved for a future consumer without adding Math content.

Outcomes are:

- `independent_success`
- `retry_success`
- `assisted_success`
- `incorrect`
- `fallback_completed`
- `unmeasured`
- `technical_failure`

## Mastery model

Item mastery ranges from 0 to 100. New items begin at 40 with zero confidence. This is an internal belief score, not a test percentage. Evidence count and confidence distinguish one observation from repeated evidence.

Current bands are:

|  Score | Band          |
| -----: | ------------- |
|   0–29 | needs support |
|  30–59 | developing    |
|  60–79 | practising    |
|  80–89 | strong        |
| 90–100 | mastered      |

These are engineering hypotheses, not educationally validated thresholds.

## Mastery rules

- Independent success produces the largest positive base change.
- Retry success increases less.
- Assisted success increases minimally; full support has no positive effect.
- Incorrect evidence causes a modest decrease.
- Fallback completion does not increase mastery.
- Technical failure and unmeasured completion do not change mastery or evidence confidence.
- Reading speed can modify a positive update by at most 1.5 points.
- Writing response time is stored but has no mastery effect in V1 because glyph timing has not been calibrated.
- Writing containment and coverage strengthen or weaken positive evidence modestly.
- All updates are clamped to 0–100 and damped near the top of the scale.

## Selection rules

The selector applies these priorities:

1. unresolved repeated confusion;
2. measured failure on the current skill;
3. explicitly due review (extension point only in V1);
4. unresolved prerequisite for the next activity;
5. mastery-based advancement when score and evidence are sufficient;
6. fast/normal independent success advancement;
7. slow or assisted-success reinforcement;
8. safe progression for fallback, unmeasured, or technical outcomes;
9. stable static order fallback.

Every result includes a machine-readable reason and a plain-language explanation. The visible Next button is an explicit escape hatch and always uses static order after recording an unmeasured event.

## Confusion model

V1 uses repeated deterministic evidence, not machine learning. Reading records `confusedWithSkillId` only when the transcript matches another real item of the same type. A confusion needs at least two observations. Three later independent successes can resolve it.

The small explicit registry contains lowercase b/d, b/p, and m/n reading pairs. Because the standard V1 Reading sequence is uppercase, matching uppercase pronunciation confusions are normalized to the corresponding lowercase shape pair. No unregistered pair is inferred automatically. A matching discrimination activity is selected when it exists; otherwise the selector returns `confusion_detected_no_activity_available` and uses stable progression.

## Reading integration

The microphone, Sarvam call, transcript matching, retry UI, Listen playback, and never-block fallback are unchanged. Reading now records:

- first accepted transcript → independent success;
- accepted second attempt → retry success;
- first real mismatch → incorrect;
- second real mismatch followed by “say it together” → fallback completed;
- microphone/STT/encoding failure → technical failure;
- manual “I said it” or Next → unmeasured.

Response time starts when Your Turn is pressed and ends when the result or failure is known. The selected activity becomes the next item; static `order` is retained as the failure fallback.

## Writing integration

Canvas grading remains order-independent. The canvas now reports attempt start/end, response time, and stroke count in addition to containment and coverage. Every valid settled trace is recorded, including successes and failures.

- first passing trace without Show Me → independent success;
- passing retry → retry success;
- passing first trace after Show Me → assisted success;
- first failed trace → incorrect;
- final failed trace followed by demonstration/advance → fallback completed;
- manual Next → unmeasured.

Legacy failed-attempt telemetry remains in place for threshold tuning.

## Persistence

`learning_attempts` is immutable history. `student_skill_mastery` is the latest materialized item state.

The client first writes mastery, history, and an outbox entry to a localStorage namespace containing the authenticated Supabase user ID. The child UI then continues immediately. A background flush calls `record_learning_attempt_v1`, which transactionally inserts the attempt and upserts mastery. A discrimination attempt identifies a registered activity; the database validates its pair and derives both skill updates in the same transaction. Attempt UUIDs are idempotency keys; duplicate calls cannot apply primary or related mastery twice. Failed entries remain in the outbox and are retried on later attempts and hydration.

Reading and Writing use the same canonical hydration path. It resolves the authenticated user, attempts to drain that user's outbox, fetches domain mastery and recent attempts, deduplicates history by attempt UUID, and reconciles mastery by `updated_at`. Any still-pending outbox entries are overlaid on the remote snapshot so an offline attempt cannot disappear merely because the server snapshot is older. The resulting history continues to provide the selector and confusion detector with their recent evidence.

Outbox flushing resolves the current Supabase session again before reading or writing a queue. A caller cannot choose another student's queue, and an entry whose attempt or mastery owner differs from the active session is rejected before the RPC. The RPC accepts no student-ID parameter; PostgreSQL derives ownership directly from `auth.uid()`. One app-level `online` listener retries pending writes after connectivity returns. RPC retries keep the original attempt UUID, so a lost response can be retried without adding mastery evidence twice.

The follow-up migration `202609100001_adaptive_engine_rpc_hardening.sql` disables the original client-projection overload by replacing its body with an unconditional rejection and revoking client execution. It preserves the signature and dependent objects; no function is dropped. An ownership conflict aborts the transactional migration. The active overload accepts raw attempt evidence only and derives ownership from `auth.uid()`.

Historical rows in `reading_item_progress` and `writing_item_progress` are intentionally not backfilled. Old completion may represent success, support, or a technical fallback, so converting it to mastery would make an unsupported claim. Mastery begins with the next measured attempt.

## RLS

The migration enables RLS and gives authenticated users read access only when `student_id = auth.uid()`. Direct client insert/update/delete is revoked. The transactional function is `SECURITY DEFINER`, uses a fixed search path, rejects null/mismatched identity, and is executable only by authenticated users.

Future parent/teacher policies can be added through relationship tables without weakening the student-owner rule.

## Failure/fallback behaviour

- Adaptive computation errors are logged in development and the route uses static order.
- Supabase failures never block the child; queued writes remain locally for retry.
- Reading and Writing hydration runs in the background and never gates their first render.
- Local-storage write failures are contained so static activity progression remains available, although durability cannot be guaranteed when browser storage itself is unavailable.
- Technical STT failure creates no negative mastery evidence.
- Manual Next guarantees forward static movement even when a confusion rule would otherwise reinforce the current item.
- Database errors are never shown to the child.

## Known assumptions

- The authenticated Supabase user ID currently represents the student-owner account.
- Client clocks provide attempt timestamps; database `created_at` records server receipt time.
- LocalStorage is available for the reliable outbox. If browser storage itself is unavailable, the route still falls back to static progression, but that attempt cannot be guaranteed durable.
- Concurrent writes acquire a transaction-scoped advisory lock per student before inserting evidence. This serializes missing-row creation and overlapping remediation pairs. Only READ COMMITTED is accepted, so the replay query sees the previous lock holder's committed evidence.

## Tunable thresholds

All V1 thresholds are in `src/modules/adaptive/constants.ts`: mastery bands, starting score, evidence requirements, deltas, assistance multipliers, speed expectations, confusion evidence, prerequisite minimums, and repeated-no-progress count.

## Persistence and recovery verification

The local persistence contracts are covered by tests for idempotent attempt insertion, authenticated ownership, newest-state reconciliation, technical-failure neutrality, shared Reading/Writing hydration, pending-outbox overlay, failed-write retention, retry-on-reconnect behavior, and duplicate prevention. The two-tab test models one stale tab hydrating from a newer durable snapshot and confirms that attempt history and evidence are not duplicated.

This repository is still not connected to a clearly marked staging project and has no test student credentials. PostgreSQL execution is now verified locally with synthetic auth fixtures. Real Supabase auth, browser refresh/logout/login restoration, and a real two-browser-tab run remain live verification requirements. A staging or local Supabase project is required before merge approval can be unconditional.

## Final verification status

| Area                                                           | Status          | Evidence                                                            |
| -------------------------------------------------------------- | --------------- | ------------------------------------------------------------------- |
| Mastery, selector, confusion, remediation logic                | STATIC VERIFIED | Automated TypeScript tests                                          |
| Reconciliation, hydration, outbox retry, duplicate suppression | STATIC VERIFIED | Mocked remote/local recovery tests                                  |
| Client ownership enforcement                                   | STATIC VERIFIED | Auth-session and tampered-outbox tests                              |
| Database RLS and RPC ownership contract                        | STATIC VERIFIED | Migration contract tests and SQL review                             |
| RPC mastery-payload hardening                                  | STATIC VERIFIED | New raw-attempt-only migration and client contract tests            |
| Remote migration presence                                      | NOT VERIFIED    | Production is confirmed; live catalog/backup review remains pending |
| Authenticated Reading/Writing persistence                      | NOT VERIFIED    | No approved development/staging account                             |
| Real refresh, logout/login, RLS, and two-tab behavior          | NOT VERIFIED    | Requires approved local/staging Supabase                            |
| Live database checks                                           | NOT VERIFIED    | No database mutation was authorized or performed                    |

## Development diagnostics

Development builds emit structured `[adaptive-persistence]` snapshots for hydration, queueing, and flushing. They include the authenticated student, persistence/hydration status, pending outbox count, latest attempt, current mastery values, and selector reason. Production builds do not emit these diagnostics, and persistence errors remain invisible to the child UI.

## Confusion Remediation

Two registered pronunciation mismatches create a confusion signal. Existing uppercase observations for B/D, B/P, and M/N are deliberately mapped to the corresponding lowercase shape-remediation pairs. One mistake or an unrelated pair does not trigger remediation.

## Discrimination Activities

The activity registry contains two variations for each pair:

- `reading.discrimination.b_d.01` and `.02`
- `reading.discrimination.b_p.01` and `.02`
- `reading.discrimination.m_n.01` and `.02`

Each variation asks the child to tap one of two lowercase symbols. The same reusable Reading card renders all six definitions. A tap creates a `reading_discrimination` attempt with the activity ID, prompt, choices, selected choice, correct choice, and both target skill IDs.

Successful discrimination contributes exactly 2 mastery points to each related lowercase skill; an incorrect choice contributes -1 point to each. One evidence count is added per related skill. This intentionally avoids applying the ordinary 8-point independent-success delta twice.

## Remediation Entry Rule

Remediation starts after two recognized mismatch observations for a registered pair. The selector prioritizes the matching activity and alternates its two variations deterministically from attempt history.

## Remediation Exit Rule

Three later independent discrimination successes resolve the derived confusion and return selection to normal progression. If the learner has fewer than three successes after five remediation attempts, the selector returns `remediation_attempt_limit_safe_progression` and resumes stable content order. There is no failure screen, punishment state, or endless remediation loop.

## Known Validation Limits

- Both SQL migrations now execute in local PostgreSQL tests. PGlite exercises SQL behavior; a separate native PostgreSQL test exercises actual two-session advisory-lock contention.
- Authenticated Reading/Writing writes and remote hydration were not exercised because no verifiably non-production Supabase environment or test account was configured.
- Browser refresh, logout/login, and real two-tab reconciliation remain live-test requirements; deterministic local simulations now cover their reconciliation mechanics.
- The migration uses additive `create table if not exists`; table-name compatibility still needs confirmation against the staging schema before application.

## Staging vs Production Status

Migrations were applied only to disposable local PostgreSQL databases. Production project `puxscqufuccztrwmibsk` is confirmed production and was not contacted or modified in this task. Live catalog conflicts, backups, function ownership/dependencies, authorized internal accounts, and application verification remain production pre-flight gates.

## Known content limitations

- Lowercase Reading content is limited to b/d, b/p, and m/n discrimination; there is no full lowercase sequence.
- No lowercase Writing content exists.
- Writing has no authored prerequisite graph.
- Reading word prerequisites use the actual uppercase letters contained in each CVC word.
- Writing timing is uncalibrated and therefore not scored.

## Future Mathematics integration

Math should add canonical `math.*` skills, typed math attempt metadata, real activity candidates, and authored prerequisites. It can then call the same service, mastery updater, selector, outbox, and database RPC without a second engine.

## Future spaced repetition integration

Mastery records already store `last_attempt_at` and `last_success_at`. The selector accepts explicitly due review skills, but V1 does not calculate decay or review intervals.

## Future Parent/Teacher reporting integration

Reports should read immutable attempts for history and `student_skill_mastery` for current state. Parent/teacher access must be added later through explicit relationship tables and RLS policies; V1 does not grant either role access.

## Production blocker remediation — 2026-09-12

Required metadata rejects missing values and JSON null explicitly. Reading, Writing, and discrimination validate their metadata shapes and outcome consistency. Remediation activity IDs and both targets must match one of the six authored definitions. Extra mastery totals in metadata are ignored; neither active RPC parameters nor related-skill projections accept client mastery state. Raw client evidence can still be fabricated by a modified client; this is bounded server-derived scoring, not proof that a child performed an activity.

After inserting a unique attempt, the RPC replays every affected skill's immutable evidence in `completed_at, id` order from initial mastery 40. Late arrivals and equal-time events therefore give the same result as chronological submission. No late evidence is skipped. Legitimate incorrect evidence may lower mastery; the guarantee is no stale snapshot overwrite, not a monotonically increasing score. Technical/unmeasured events preserve score and evidence count; fallback preserves score but counts as non-independent evidence according to V1 semantics. Last-attempt/success timestamps remain event-time maxima. The projection's `updated_at` uses server publication time and advances even for late arrivals.

Replay cost grows with the student's history. Before significant scale, benchmark realistic histories and consider deterministic checkpoints. Never prune durable attempts without a replay-compatible checkpoint. Existing legacy evidence, if any, must be audited before switching: replay trusts previously stored records, so incompatible or fabricated historical metadata is a pre-flight blocker.

Run `npm test` for embedded PostgreSQL behavior plus the existing suites. For real multi-session tests, set `ADAPTIVE_TEST_PG_BIN` to a local PostgreSQL bin directory, then run `npm run test:adaptive:postgres`. The harness creates its own temporary cluster on an ephemeral localhost port, uses synthetic auth fixtures, reads no application credentials, and stops the server afterward. Temporary cluster files remain under the OS temp directory for diagnostics.

For a fresh production rollout, use only `supabase/production/202609120001_adaptive_engine_atomic.sql`. It creates the final schema and 12-argument RPC in one transaction, never creating the insecure overload. It rejects any pre-existing adaptive relation/index or RPC name. Do not bulk-apply the historical two-step migrations. The paired `202609120001_adaptive_engine_rollback.sql` removes only an empty, marked, unchanged installation and aborts on data or external dependencies. See `supabase/production/README.md` for the object manifest and recovery procedure. Authenticated catalog and backup verification remain required before production application.
