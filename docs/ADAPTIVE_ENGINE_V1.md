# Adaptive Engine V1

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

| Score | Band |
| ---: | --- |
| 0–29 | needs support |
| 30–59 | developing |
| 60–79 | practising |
| 80–89 | strong |
| 90–100 | mastered |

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

The client first writes mastery, history, and an outbox entry to a localStorage namespace containing the authenticated Supabase user ID. The child UI then continues immediately. A background flush calls `record_learning_attempt_v1`, which transactionally inserts the attempt and upserts mastery. A discrimination attempt can include at most one related mastery row, allowing both members of its pair to be updated in the same transaction. Attempt UUIDs are idempotency keys; duplicate calls cannot apply primary or related mastery twice. Failed entries remain in the outbox and are retried on later attempts and hydration.

The service hydrates recent remote history and mastery on Reading/Writing mount. Newer mastery wins during reconciliation.

Historical rows in `reading_item_progress` and `writing_item_progress` are intentionally not backfilled. Old completion may represent success, support, or a technical fallback, so converting it to mastery would make an unsupported claim. Mastery begins with the next measured attempt.

## RLS

The migration enables RLS and gives authenticated users read access only when `student_id = auth.uid()`. Direct client insert/update/delete is revoked. The transactional function is `SECURITY DEFINER`, uses a fixed search path, rejects null/mismatched identity, and is executable only by authenticated users.

Future parent/teacher policies can be added through relationship tables without weakening the student-owner rule.

## Failure/fallback behaviour

- Adaptive computation errors are logged in development and the route uses static order.
- Supabase failures never block the child; queued writes remain locally for retry.
- Technical STT failure creates no negative mastery evidence.
- Manual Next guarantees forward static movement even when a confusion rule would otherwise reinforce the current item.
- Database errors are never shown to the child.

## Known assumptions

- The authenticated Supabase user ID currently represents the student-owner account.
- Client clocks provide attempt timestamps; database `created_at` records server receipt time.
- LocalStorage is available for the reliable outbox. If browser storage itself is unavailable, the route still falls back to static progression, but that attempt cannot be guaranteed durable.
- Cross-device simultaneous mastery updates are last-update-wins by `updated_at`; a server-authoritative replay model is a future hardening step.

## Tunable thresholds

All V1 thresholds are in `src/modules/adaptive/constants.ts`: mastery bands, starting score, evidence requirements, deltas, assistance multipliers, speed expectations, confusion evidence, prerequisite minimums, and repeated-no-progress count.

## Live Persistence Verification

The local persistence contracts are covered by tests for idempotent attempt insertion, authenticated ownership, newest-state reconciliation, and technical-failure neutrality. This repository was not connected to a clearly marked staging project and had no test student credentials during this verification, so authenticated remote writes, refresh restoration, logout/login restoration, and two-tab reconciliation remain unverified. A staging Supabase project and test account are required before merge approval can be unconditional.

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

- Migration behavior was reviewed and contract-tested but not executed against PostgreSQL in this task.
- Authenticated Reading/Writing writes and remote hydration were not exercised because no verifiably non-production Supabase environment or test account was configured.
- Browser refresh, logout/login, and two-tab reconciliation therefore remain live-test requirements.
- The migration uses additive `create table if not exists`; table-name compatibility still needs confirmation against the staging schema before application.

## Staging vs Production Status

No migration was applied. No production database was touched. The only configured Supabase fallback was a single unlabelled project, which was treated as potentially production. The next verification must use an explicitly identified staging/development project.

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
