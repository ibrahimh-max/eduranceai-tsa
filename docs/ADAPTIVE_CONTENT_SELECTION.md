# Adaptive Content Selection

The Adaptive Content Selection System is a pure decision layer over the existing Adaptive Engine, Child Mastery Model, prerequisite graph, and spaced-repetition scheduler. It does not store attempts, mastery, review timing, or selector decisions.

## Contract

Every selection call supplies an explicit mode and `asOf` timestamp. Given the same learner model, candidates, session history, policy, and time, the result is identical. The result contains the selected candidate, stable reason, mode, priority score, contributing signals, fallback flag, and human-readable explanation.

The six modes are:

- `SEQUENTIAL`: preserve authored order; learner signals cannot interrupt.
- `ADAPTIVE`: select from allowed remediation, prerequisite, review, mastery, confidence, and recent-evidence signals.
- `REVIEW`: prefer due scheduler state, strengthening unresolved prerequisites first; fresh skills do not become reviews.
- `REMEDIATION`: prefer a matching active-confusion activity, then weak-skill repair, with deterministic escape.
- `PREREQUISITE`: strengthen the prerequisite of the next authored target.
- `MIXED`: combine adaptive priorities while enforcing review and remediation quotas.

The centralized thresholds, priority tiers, penalties, and per-mode session policies live in `src/modules/adaptive/selectionConfig.ts`. Higher-priority signals are dominant tiers rather than additive votes, so several low-priority observations cannot outrank active remediation or a prerequisite gap. Deterministic ordering uses `sequenceIndex`, then `order`, then `activityId`.

## Sources of truth

- Durable evidence and stored mastery remain `learning_attempts` and `student_skill_mastery`.
- The Child Mastery Model supplies skill mastery, effective mastery, confidence, trends, confusion signals, and existing scheduler output.
- The existing prerequisite graph remains canonical; candidate metadata can carry the same authored prerequisite relationship when a registry supplies it.
- Session history is transient caller input used only for repetition cooldowns and quotas.

Selection never writes or mutates learner state. Technical failures and unmeasured attempts are removed at the evidence boundary and cannot change ranking. Missing state, sparse evidence, malformed candidate metadata, or incompatible candidates fall back to stable authored order.

## Product integration

Reading and Writing call the service with `SEQUENTIAL` mode. Their authored activity order therefore controls child-facing navigation while attempts and mastery continue to be recorded underneath. Restoration also defaults to sequential behavior; adaptive restoration must be explicitly requested.

Future Mathematics content uses the same candidate fields and selector APIs. A Math registry supplies `math.*` skills, activity types, sequence indexes, and prerequisite IDs; no selector branch or Reading-specific rule is required.

## Session safeguards

Session activity IDs receive a hard repeat penalty; completed-attempt exposure receives a softer penalty to allow useful reinforcement. Three consecutive measured attempts on the same skill also trigger a cooldown. Technical failures and unmeasured attempts cannot reset that streak. Once the existing scheduler declares a review due, prior learning success does not suppress it. Mixed sessions enforce review/remediation quotas, and remediation exits when its variations are exhausted or the existing five-attempt limit is reached across variations. These safeguards are deterministic and do not create persistence.

Sequential navigation bypasses model derivation entirely. Adaptive derivation uses owner-filtered, deduplicated, non-future measured evidence; corrupt evidence or an invalid/stale model takes the static fallback without writing defaults. Ranking and selection share these fallback decisions. Readiness checks follow the existing prerequisite graph for the next authored target and out-of-sequence reviews, including prerequisite chains.
