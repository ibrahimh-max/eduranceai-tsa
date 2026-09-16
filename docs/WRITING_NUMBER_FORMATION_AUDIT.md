# Number Formation (Writing) — audit, not a build

Per the brief: check first whether digit stroke data already exists from
the original Writing build before authoring anything new.

## Finding: it already exists, and it was already fully integrated

`modules/writing/data/numbers.ts` already authors guide-path stroke data
for digits 0-9, in the exact same restricted-SVG-path format
(`M`/`L`/`Q`, absolute coordinates, 0-100 viewBox) as
`modules/writing/data/letters.ts`. Nothing needed to be written.

Traced the full integration path to confirm it's wired the same way
letters are, not just present but orphaned:

1. **Registry** — `modules/writing/index.ts` merges `numberItems` into
   `BASE_ITEMS` alongside `letterItems`, then expands both through the same
   four support levels (trace/faded/guided/independent) via the shared
   `LEVELS` table. Numbers get no special-casing beyond a slightly higher
   base `difficultyLevel` (2 vs. 1 for letters) — the same content pipeline,
   not a parallel one.
2. **Adaptive generator** — `writingSkillIdForItem()` in
   `modules/adaptive/skills.ts` already handles `kind: "number"`, producing
   `writing.number.${N}` skill ids; `WritingSkillId`'s type already includes
   the `` `writing.number.${number}` `` template literal. `writingCandidates()`
   converts every item `getWritingItems()` returns — numbers included — into
   `AdaptiveCandidate`s with no filtering by kind.
3. **Skill graph / mastery** — `skillGraphRegistry.ts`'s
   `createDefaultSkillGraph()` builds `DEFAULT_SKILL_GRAPH` from
   `writingCandidates(getWritingItems())`, so `writing.number.*` skills are
   already present in the graph, and `DEFAULT_MASTERY_REGISTRY`
   (`mastery/registry.ts`) derives its concepts directly from that same
   graph — meaning digit-formation mastery is tracked with zero additional
   wiring. `canonicalConceptId()` maps `writing.number.*` to
   `"number_formation"`, its own concept, distinct from letter formation.
4. **Route** — `routes/writing.tsx`'s `adaptiveCandidates` is built from
   `getWritingItems().filter((item) => item.supportLevel === "trace" && item.kind !== "word")`
   — the filter excludes only `word`, so numbers flow through the same
   practice session as letters, in the same fixed sequential order
   (`BASE_ITEMS` is sorted by `order`, with letters A-Z at 10-260 and
   numbers 0-9 at 270-360).

## No gap found, no fix needed

The brief's contingency ("if present but not integrated into the canonical
adaptive/mastery stack, that's the actual gap to close") does not apply —
every integration point already treats numbers identically to letters.
This audit made no code changes.

## Verification performed

- Read `modules/writing/data/numbers.ts`, `letters.ts`, `types.ts`,
  `index.ts`, `modules/adaptive/skills.ts`, and
  `modules/adaptive/skillGraphRegistry.ts` end to end.
- Confirmed via `grep` that no other file special-cases `kind === "number"`
  in a way that would exclude it from any stage of the pipeline.
- No test changes needed — existing Writing tests already exercise
  `getWritingItems()`'s full registry, numbers included.
