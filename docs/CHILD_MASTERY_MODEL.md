# Child Mastery Model

## Purpose and boundary

The Child Mastery Model is the deterministic analytics layer above Adaptive Engine V1. The Adaptive Engine owns attempt capture, durable per-skill mastery, activity selection, retry/reconciliation, and authenticated persistence. The Child Mastery Model reads that evidence and answers: “What do we currently know about this child as a learner?”

It does not write attempts, replace the selector, generate state with an LLM, or create a second source of truth. Current state comes from `student_skill_mastery`; longitudinal explanations are replayed deterministically from `learning_attempts`.

```text
learning_attempts -> student_skill_mastery -> Child Mastery Model
                                              |-> adaptive consumers
                                              |-> reports
                                              |-> parent dashboard
                                              `-> future domains
```

## Public API

`src/modules/mastery` exports:

- `getChildMasteryModel` for pure, deterministic calculation from canonical attempts and masteries.
- `loadChildMasteryModel` for authenticated loading from Supabase followed by pure calculation.
- `getSkillMastery`, `getConceptMastery`, `getDomainMastery`, `getMasteryHistory`, and `getLearningSignals` for query access.
- `createMasteryRegistry` and `DEFAULT_MASTERY_REGISTRY` for curriculum grouping.

The loader obtains the authenticated user from Supabase, filters both queries to that ID, relies on existing RLS, and verifies that the authenticated user did not change while reads were in flight.

## Skill status and evidence

Statuses are deterministic:

| Status         | Rule                                           |
| -------------- | ---------------------------------------------- |
| `not_assessed` | no measurable evidence or no score             |
| `emerging`     | fewer than 3 evidence items, or score below 45 |
| `developing`   | sufficient evidence and score 45–79.99         |
| `strong`       | sufficient evidence and score 80–89.99         |
| `mastered`     | sufficient evidence and score 90–100           |

One success therefore remains `emerging`, regardless of its score. `sufficientEvidence` becomes true at three measurable evidence items.

Child-model confidence is bounded from 0 to 1. It never exceeds durable skill confidence. Independent success and measured incorrect attempts contribute full evidence quality; retry success contributes 0.75; assisted success 0.5; fallback completion 0.25; technical failure and unmeasured activity contribute zero. Concept and domain confidence are further reduced by curriculum coverage, preventing sparse observations from becoming high-confidence conclusions.

## Concepts and domains

Concepts are configuration, not stored state. The default registry groups Reading into uppercase letters, lowercase letters, numbers, and simple words, and Writing into uppercase letters, lowercase letters, and numbers. Aggregates use current child skill views and expose coverage, evidence, strongest/weakest skills, and trend.

Domain summaries independently report Reading and Writing and are generic over `LearningDomain`. A future Mathematics implementation adds Math skill IDs and concept definitions through `createMasteryRegistry`; aggregation code does not change.

## Trends, signals, and history

Trend uses at most the six most recent measurable mastery events within the 30-day window ending at `asOf`:

- fewer than two measurable events: `insufficient_evidence`
- cumulative movement greater than 2 points: `improving`
- cumulative movement below -2 points: `declining`
- otherwise: `stable`

Learning signals include unresolved known confusions, repeated incorrect attempts, retry and assisted-success dependence, technical/unmeasured counts, recent improvement/regression, response-time patterns, low-evidence skills, and evidence older than 60 days. Recent attempt counts use a 30-day window. Pure calculation requires an explicit `asOf` timestamp, keeping identical inputs reproducible; the authenticated loader supplies the current time when its caller does not choose one.

History is derived by ordering attempts by timestamp instant and attempt ID, then replaying the existing mastery functions. Duplicate IDs are counted once; conflicting duplicates and mixed-owner standalone histories are rejected. Each event records the causing attempt, before/after score, delta, direction, outcome, assistance, evidence inclusion, and an explanation. Reading discrimination updates both target-skill histories and confidence inputs. No snapshot table is required and no conflicting mastery state is introduced. Zero-evidence initial scores are excluded from aggregate scores and assessed coverage. Technical/unmeasured events cannot create confusion signals or refresh evidence recency.

The loader rechecks durable mastery after reading history and rejects concurrent changes so callers can retry instead of displaying inconsistent profile data. Authentication failures and user changes also fail the read without returning a profile.

## Persistence and security

No database migration is required. The model reads the two existing Adaptive Engine tables. It does not add client write paths, grants, policies, functions, or production objects. Existing authenticated ownership, RLS, hardened RPC, idempotency, and outbox behavior are unchanged.

## Known limitations

- Response-time classification currently applies only where Adaptive Engine speed expectations exist; Writing remains `insufficient_evidence` until motor-development timing rules are defined.
- The authenticated loader pages through durable evidence. Very long histories may eventually need server-side materialized reporting for latency, but pagination does not truncate model history.
- The default lowercase concept groups are ready for remediation/future curriculum, but standard Reading and Writing sequences currently teach uppercase items.
- Trend is deliberately explainable and directional; it is not a statistical forecast.
