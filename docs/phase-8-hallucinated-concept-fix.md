# Phase 8 — Hallucinated-concept check fixed to the real namespace

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## The bug (measured before fixing)

`src/routes/report.tsx`'s per-subject performance sentence
(`buildSubjectSummary`) generates a templated sentence naming a real
concept (e.g. "Mathematics is confident here — especially with Arithmetic
Progressions.") and passes it through `moderateText(s, { conceptName })`
before rendering it. `moderation.ts`'s hallucinated-concept check validated
`conceptName` against `@/modules/content`'s **mock** concept catalog
(~20 placeholder concepts, e.g. "Motion", "Newton's Laws") — a different ID
space from the ~150 real concepts in `conceptDictionary.ts` /
the live question bank.

Instrumented a real diagnostic run (SSC Grade 10, all three subjects
"Strong") and logged every `buildSubjectSummary` call before changing
anything:

| Subject | Concept named | Passed moderation? |
|---|---|---|
| Mathematics | Arithmetic Progressions | **No — fell back** |
| Science | Acids & Bases | **No — fell back** |
| Social Studies | Agriculture | **No — fell back** |

**3 of 3 (100%) fell back to the generic template** (`"{name} is confident
here — keep the momentum going."`) even though every sentence was accurate
and every concept real. This had been silently true for every "Strong"
subject on every report since the dynamic-sentence work shipped — nothing
in the UI signaled a fallback had occurred, since the generic sentence
still reads as plausible copy.

## The fix

1. `moderation.ts`'s hallucinated-concept check now validates against
   `conceptDictionaryData.ts` (`isKnownConceptName`) — the real concept
   namespace — instead of `@/modules/content`. That data file was split out
   of `conceptDictionary.ts` specifically so `moderation.ts` can import it
   without an import cycle (`conceptDictionary.ts` itself imports
   `moderateText`).
2. Every `buildSubjectSummary` fallback (in either the "Strong" or
   weak-concept branch) is now logged to `moderation_log` via
   `recordModerationEvent({ source: "report_sentence", ... })` — a silent
   fallback is exactly the failure mode that hid this bug, so every
   fallback now leaves a trace with the rejection reason and concept slug.

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 8: allow 'report_sentence' as a moderation_log source
-- =============================================================================

alter table public.moderation_log
  drop constraint if exists moderation_log_source_check;

alter table public.moderation_log
  add constraint moderation_log_source_check
  check (source in ('lesson', 'doubt_output', 'doubt_input', 'report_sentence'));
```

## Re-verification (after the fix, same MRI data)

Reloaded `/report` with the identical cached diagnostic result used for the
"before" measurement above — no re-diagnostic needed, since the bug is in
the moderation check, not the underlying data:

| Subject | Concept named | Passed moderation? |
|---|---|---|
| Mathematics | Arithmetic Progressions | **Yes** |
| Science | Acids & Bases | **Yes** |
| Social Studies | Agriculture | **Yes** |

Fallback rate: **0 of 3 (0%)**, down from 100%. The report now renders
"Mathematics is confident here — especially with Arithmetic Progressions.
Keep the momentum going." (and the equivalent for Science/Social Studies)
instead of the generic sentence.

## Notes

- Residual gap: a concept slug with no `conceptDictionary.ts` entry (found
  during the Phase 6 cross-validation: only `time`, SSC Grade 6) gets a
  mechanically title-cased fallback name from `getConceptInfo()`. That name
  IS included in `KNOWN_CONCEPT_NAMES` (derived the same way), so it still
  passes — the only names that fail now are ones that don't match any real
  slug or its deterministic fallback, i.e. genuinely invented names.
- `modules/reports/generator.ts`, `modules/assessment/*`, and
  `routes/assessment.tsx` have the *same class* of mock-catalog mismatch
  bug (confirmed via code audit) but are marked with
  `// FIXME: mock catalog namespace mismatch` comments rather than fixed —
  they are unreachable today (dead/dormant modules, `/assessment` is
  `beforeLoad`-redirected), so fixing them was out of scope for this pass.
