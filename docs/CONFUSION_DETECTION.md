# Confusion Detection System

## Source of truth

Confusion state is a deterministic projection of canonical `LearningAttempt` history. It is not
stored separately and does not change mastery, the prerequisite graph, or review schedules.
`classifyAttemptEvidence` remains the only evidence classifier; `orderedUniqueAttempts` supplies
stable ordering and replay-safe deduplication.

Only valid, measurable, genuinely incorrect attempts with a configured source/response
relationship can create evidence. Technical failures, manual fallback, aborted or malformed
attempts, unsupported relationships, and one-off mistakes cannot activate remediation.

## Direction and lifecycle

Relationships are directional. Evidence for `b -> d` never creates `d -> b`; a bidirectional view
is derived by observing both records. Current state is derived in attempt order:

- `isolated`: one retained mistake; excluded from persistent-confusion results.
- `emerging`: repeated evidence reaches `minimumEvidence` and becomes active.
- `confirmed`: evidence reaches `confirmedEvidence` and remains active.
- `improving`: independent successful discrimination follows active evidence.
- `resolved`: `resolutionSuccesses` consecutive independent discrimination successes are reached.

A later matching error reactivates the same historical record and increments `recurrenceCount`.
No evidence is erased. Thresholds and bounded recent-evidence output are centralized in
`CONFUSION_THRESHOLDS` and may be overridden for a configured domain.

## Domain adapters

Reading's existing `b/d`, `b/p`, and `m/n` mappings are registered as relationships, with the
uppercase lesson IDs normalized to their existing lowercase remediation targets. The core engine
does not inspect letter identity. A future Writing or Math adapter supplies:

- directional `ConfusionRelationship` definitions;
- `metadata.confusedWithSkillId` on measurable incorrect attempts;
- optional `metadata.confusionTargetSkillIds` on independent recovery activities;
- the canonical `SkillGraph` when strict registry validation is required.

The existing Reading discrimination activities remain the remediation implementation and retain
their session escape limit. Sequential Reading and Writing modes are unchanged.

## Public API

- `detectConfusions`: persistent and resolved directional records.
- `getConfusionState`: includes isolated state for one exact direction.
- `getActiveConfusions`: active-only projection for selectors and review signals.
- `getBidirectionalConfusions`: reporting-only pairs derived from two directional records.
- `getConfusionSeverity`: canonical current severity.
- `getRemediationTargets`: authored target pair.
- `explainConfusion`: stable structured explanation with recent evidence references.

The Child Mastery Model invokes the detector once per model build, then exposes active,
recently-resolved, and recurring projections. Spaced repetition consumes only the active signal as
an independent priority input; it does not own confusion lifecycle logic.

## Persistence and production

No table, RPC, RLS policy, migration, or production change is required. Existing attempt metadata
JSON can carry the optional generic relationship fields while legacy Reading metadata remains
compatible.
