# Learning Attempt Tracking

`src/modules/adaptive/attempts.ts` is the canonical boundary for learner-attempt creation,
validation, evidence classification, normalization, ordering, and deduplication. Mastery,
the Child Mastery Model, content selection, review scheduling, confusion detection, and
reconciliation consume this boundary rather than interpreting outcomes independently.

## Evidence contract

| Outcome                             | Classification                      | Mastery                               | Review | Confusion                                 |
| ----------------------------------- | ----------------------------------- | ------------------------------------- | ------ | ----------------------------------------- |
| `independent_success`               | positive measured evidence          | yes                                   | yes    | no                                        |
| `retry_success`, `assisted_success` | weaker assisted positive evidence   | yes                                   | yes    | no                                        |
| `incorrect`                         | negative measured evidence          | yes                                   | yes    | yes, when valid confusion metadata exists |
| `fallback_completed`                | measured full-support participation | evidence count only; zero score delta | no     | no                                        |
| `unmeasured`                        | neutral manual/incomplete event     | no                                    | no     | no                                        |
| `technical_failure`                 | neutral diagnostic event            | no                                    | no     | no                                        |

Manual fallback is represented by `outcome: unmeasured`, `success: null`, and category
`manual_fallback`. An aborted event uses the same neutral outcome with category `aborted`.
Neither can masquerade as successful learning.

## Categories and context

The categories are `learning`, `review`, `remediation`, `prerequisite`, `assessment`,
`manual_fallback`, `technical_failure`, and `aborted`. Category, concept, content, and
optional session context are stored in the existing `metadata_json` object. The skill graph
remains canonical for skill, concept, and activity ownership.

## Persistence and recovery

The existing UUID attempt ID is the idempotency key from local history through outbox replay
and the authenticated RPC. Duplicate IDs with identical evidence collapse; conflicting
evidence is rejected. Histories are sorted by parsed completion instant and then attempt ID,
which is stable for equal timestamps and late/offline arrival.

No database migration is required: the existing `learning_attempts` columns and
`metadata_json` already represent the contract. The existing authenticated RPC, RLS,
idempotent primary key, outbox, and reconciliation paths remain the persistence model.
