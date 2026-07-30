# Phase 7 — Teaching Screen (Maths) + roadmap progress

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What ships

A new table, `public.roadmap_concept_progress`, records "Mark as Understood"
taps from the Teaching Screen so completed concepts survive across devices.
One row per `(user_id, subject, concept)`.

```sql
-- =============================================================================
-- Edurance — Phase 7: Roadmap concept progress (idempotent)
-- =============================================================================

create table if not exists public.roadmap_concept_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  board text not null,
  subject text not null,
  concept text not null,
  status text not null default 'complete' check (status in ('complete')),
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, subject, concept)
);

alter table public.roadmap_concept_progress enable row level security;

drop policy if exists "Users manage their own roadmap progress" on public.roadmap_concept_progress;
create policy "Users manage their own roadmap progress"
  on public.roadmap_concept_progress
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists idx_roadmap_progress_user
  on public.roadmap_concept_progress (user_id);
```

## Notes

- Written by `src/modules/roadmap/progressService.ts`, called from
  `src/modules/roadmap/progress.ts`'s `markUnderstood()` — itself invoked
  from the Teaching Screen's "Mark as Understood" button
  (`src/routes/teaching.tsx`). The local write (`localStorage`, key
  `edurance.roadmap.completed.v1`) is the source of truth for the UI and
  happens synchronously; the Supabase write is a best-effort mirror on top,
  same fallback convention as `phase-4-speed-run-validation.md` — if this
  migration hasn't been applied yet, the roadmap still flips to "complete"
  for the student, it just won't persist across devices/browsers.
- Only Mathematics has interactive teaching content today (see
  `src/modules/teaching/math/practiceProblems.ts` — only `linear_equations`
  has an authored practice set). Marking any other concept "Understood"
  still writes a row here; the gate on *reaching* the Teaching Screen for a
  concept without content lives in the roadmap UI
  (`hasMathTeachingContent`), not in this table.
