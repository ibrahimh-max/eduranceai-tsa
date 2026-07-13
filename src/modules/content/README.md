# content module

Canonical learning hierarchy for Edurance:

```
Board → Grade → Subject → Chapter → Concept → Bloom Level
```

Every question, lecture, and mastery score is anchored to a **Concept ID**.
The app must never score by subject alone — always by concept.

## Layout

- `types.ts` — TypeScript models (`Board`, `Chapter`, `Concept`, `Question`, `Lecture`, `BloomLevel`, …).
- `data/` — mock placeholder data. One file per collection.
- `index.ts` — barrel + query helpers (`getConceptsFor`, `getQuestionsForConcept`, `getLecturesForConcept`, …).

## Rules

- Diagnostic, Teaching, Assessment, Reports must import from `@/modules/content`
  (never from `data/*` directly) so a real backend can replace this layer.
- MVP Bloom levels: `remember`, `understand`, `apply`. The full six-level set
  is defined on `BloomLevel` and reserved for later sprints.
- Question types supported: `mcq`, `true_false`, `drag_drop`, `match`, `sort`,
  `order`, `image`.
- Placeholder video URLs live under `https://placeholder.edurance.local/...`
  and MUST be swapped before production.
