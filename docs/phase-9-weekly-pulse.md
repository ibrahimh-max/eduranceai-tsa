# Phase 9 — Weekly Pulse Check + before/after report

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What ships

Three schema changes support the Weekly Pulse Check (EDURANCE.md Sections
3.8 / 4.9):

1. **`public.pulse_schedule`** (new) — one row per user, tracking when the
   next pulse is due. "Store `nextPulseDue` on the student profile" is
   implemented as its own table rather than new columns on
   `student_profiles`: that table's service (`modules/students/service.ts`)
   upserts a fixed, fully-specified row shape on every onboarding save, so
   bolting scheduling fields onto it risks a profile-only save clobbering
   pulse state. A dedicated table keyed 1:1 by `user_id` avoids that
   coupling — the same reasoning as `diagnostic_attempts` / `moderation_log`
   / `roadmap_concept_progress` each getting their own table.
2. **`public.served_questions`** (new) — every question_id a student has
   been shown, across both the diagnostic and every pulse. A retest picks
   a different question per concept where the bank has one; without this
   table (or with it unmigrated) the app still works, it just can't
   guarantee freshness — see `modules/pulse/servedQuestions.ts`.
3. **`public.diagnostic_attempts.type`** (altered) — distinguishes the
   initial 40-question diagnostic from a 10-question pulse retest.
   Existing rows default to `'diagnostic'`.

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 9: Weekly Pulse Check (idempotent)
-- =============================================================================

create table if not exists public.pulse_schedule (
  user_id uuid primary key references auth.users(id) on delete cascade,
  next_pulse_due timestamptz not null,
  last_attempt_at timestamptz not null,
  last_attempt_type text not null check (last_attempt_type in ('diagnostic', 'pulse')),
  updated_at timestamptz not null default now()
);

alter table public.pulse_schedule enable row level security;

drop policy if exists "Users manage their own pulse schedule" on public.pulse_schedule;
create policy "Users manage their own pulse schedule"
  on public.pulse_schedule
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.served_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  attempt_type text not null check (attempt_type in ('diagnostic', 'pulse')),
  served_at timestamptz not null default now(),
  unique (user_id, question_id)
);

alter table public.served_questions enable row level security;

drop policy if exists "Users manage their own served questions" on public.served_questions;
create policy "Users manage their own served questions"
  on public.served_questions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists idx_served_questions_user
  on public.served_questions (user_id);

alter table public.diagnostic_attempts
  add column if not exists type text not null default 'diagnostic';

alter table public.diagnostic_attempts
  drop constraint if exists diagnostic_attempts_type_check;

alter table public.diagnostic_attempts
  add constraint diagnostic_attempts_type_check
  check (type in ('diagnostic', 'pulse'));
```

## Notes

- **Mastery threshold**: proposed at **75%** (`PULSE_MASTERY_THRESHOLD` in
  `modules/pulse/merge.ts`). A concept crossing this on a pulse retest is
  marked complete via `roadmapProgress.markUnderstood()` and drops out of
  the active roadmap.
- **Scoring reuse**: `modules/pulse/merge.ts` reuses
  `deriveFromConceptAnalysis()` (factored out of `mri.ts`'s
  `generateLearningMRI`) rather than a parallel scorer. `subject_analysis`
  / `tier_analysis` are deliberately left as the baseline's — a 10-question
  pulse retests specific concepts, not a whole subject, so subject-wide
  percentages shouldn't be skewed by a spot check.
- **Speed-run validation reuse**: `validateDiagnosticAttempt`
  (`src/lib/diagnostic-validation.functions.ts`) now takes an
  `attemptType: "diagnostic" | "pulse"` param and picks the matching
  minimum active-time gate (8 min / 40 questions vs 2 min / 10 questions)
  — same function, same formula, no duplicate gate.
- **History preservation**: `saveMRI()` always `INSERT`s (never updates),
  so the pulse's merged MRI becomes the new "latest" row and the
  pre-pulse MRI becomes what `fetchPreviousMRI()` returns — no new
  history mechanism was needed for the before/after comparison.
- **Question exhaustion**: several concepts in the live bank have only one
  authored question total. When the bank has no unserved alternative for a
  concept, the pulse reuses that question rather than skipping the
  concept — flagged via `PulseQuestionSlot.reused` and surfaced in the
  pulse intro screen's note, never silently absorbed.
- Every table here is best-effort, same fallback convention as every prior
  phase: if unmigrated, the local cache (`localStorage`) keeps the pulse
  and roadmap fully functional for the current device/session; only
  cross-device sync and admin visibility are lost.
