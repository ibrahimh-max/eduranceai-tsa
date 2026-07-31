# Phase 10 — `served_questions` history fix

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What this fixes

`public.served_questions` (phase 9) was keyed `unique (user_id,
question_id)`, so re-serving a question — e.g. a pulse reusing a question
because the bank had no unserved alternative for that concept, or a
future diagnostic retake — **overwrote** the original row instead of
adding a new one. Confirmed live: after a diagnostic (30 questions) plus a
pulse (10 questions, all 10 forced to reuse diagnostic questions because
the bank was exhausted), the table held 40 rows, not 50 — the pulse's
upserts had silently rewritten 10 of the diagnostic's rows, flipping their
`attempt_type` from `'diagnostic'` to `'pulse'` and losing the fact they
were first served during the diagnostic.

The anti-repeat lookup itself (`modules/pulse/generate.ts`'s `excluded =
servedQuestions.getAll()`) was never affected by this — it reads the
local `localStorage` cache (`servedQuestions.ts`), which is a plain
`Set<string>` of question_ids and stays correct regardless of the remote
schema. This table is a best-effort remote mirror for history/audit
purposes only; it is never queried live to decide freshness.

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 10: served_questions history fix (idempotent)
-- =============================================================================

alter table public.served_questions
  add column if not exists attempt_id text not null default 'legacy_' || id::text;

alter table public.served_questions
  alter column attempt_id drop default;

alter table public.served_questions
  drop constraint if exists served_questions_user_id_question_id_key;

alter table public.served_questions
  drop constraint if exists served_questions_user_id_question_id_attempt_id_key;

alter table public.served_questions
  add constraint served_questions_user_id_question_id_attempt_id_key
  unique (user_id, question_id, attempt_id);

create index if not exists idx_served_questions_user_question
  on public.served_questions (user_id, question_id);
```

Existing rows get a synthetic `attempt_id` (`'legacy_' || id`) so the new
unique constraint has something non-null and non-colliding to key off —
their history was already flattened by the phase-9 upsert bug and can't be
reconstructed, but no further data loss occurs from here.

## Code changes

- `modules/pulse/servedQuestionsService.ts` — `recordServedQuestions` now
  takes an `attemptId` param, included in the payload; `upsert` moved to
  `onConflict: "user_id,question_id,attempt_id"`.
- `modules/pulse/servedQuestions.ts` — `markServed(questionIds,
  attemptType, attemptId)` threads the id through.
- `routes/diagnostic.tsx` / `routes/pulse.tsx` — both already build a
  `synthSession` with a `session_id` right before the `markServed` call;
  that id is reused as `attemptId` rather than inventing a second
  identifier for the same submission.

## Notes

- This is purely additive/corrective — no behavior a parent or student
  sees changes. It only affects what `served_questions` can prove about
  history if queried directly (analytics, support debugging), not the
  live "don't repeat a question" guarantee, which was never broken.
