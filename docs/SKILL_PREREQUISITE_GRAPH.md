# Skill & Prerequisite Graph

The canonical graph is the existing Adaptive Engine prerequisite architecture formalized into one validated, domain-agnostic model. It is static source configuration: no table, migration, RPC, or second mastery store is introduced.

## Sources and responsibilities

- Reading and Writing content registries author skills, activities, order, difficulty, concept metadata, and prerequisite IDs.
- `src/modules/adaptive/skillGraphRegistry.ts` normalizes those definitions into `DEFAULT_SKILL_GRAPH`.
- `src/modules/adaptive/prerequisites.ts` owns validation, traversal, readiness, gaps, unlocks, and progression queries.
- The Child Mastery Model remains the source for mastery, effective mastery, evidence, and confidence. The graph consumes those values and never scores attempts or mutates learner state.
- Spaced Repetition owns review timing. Confusion detection owns confusion pairs. Neither is encoded as graph edges.
- Adaptive Content Selection consumes graph readiness. Reading and Writing continue to request `SEQUENTIAL` mode, so the learner-facing order is unchanged.

The default Mastery Registry is projected from the graph's concept membership. This removes the prior duplicate list of Reading and Writing skills while preserving the existing concept IDs.

## Validation

`validateSkillGraph` returns structured validation errors. `createSkillGraph` rejects invalid input with `SkillGraphValidationError`. Validation covers malformed definitions, duplicate skill IDs, missing references, self-dependencies, duplicate edges, cycles, and cross-domain edges unless the target skill explicitly allows them.

All traversal is cycle-safe and deterministic. Definitions use authored order and stable skill IDs; direct prerequisites, transitive prerequisites, dependents, descendants, gaps, blocked/unlocked skills, and newly unlocked skills have stable output.

## Readiness

`getReadiness` returns `READY`, `NOT_READY`, `INSUFFICIENT_EVIDENCE`, or `UNKNOWN`, plus required, mastered, weak, missing, and detailed gap lists. Thresholds are centralized in `SKILL_READINESS_THRESHOLDS` and reuse the Adaptive Engine's existing prerequisite score/evidence constants.

When a Child Mastery Model is supplied, readiness consumes its stored mastery, confidence, and scheduler-derived effective mastery. Sparse or absent evidence is conservative. Stored mastery is not changed, decayed, or duplicated.

## Extension

A future Mathematics registry can define skills such as number recognition, counting, quantity comparison, addition foundations, addition, and subtraction using the same `SkillDefinition` model. No generic traversal, readiness, mastery, or selection code needs a Math-specific branch.
