# Phase 12 — Writing Practice

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What ships

Two independent tables for the new `/writing` feature (trace letters A–Z
then digits 0–9 with a finger or mouse). Neither touches any existing
table, including the Phase 11 reading-practice ones.

### `public.writing_item_progress`

One row per (parent account, character) the child has traced
successfully — mirrors `reading_item_progress`'s shape (Phase 11), just
with `item_kind` instead of `item_type` (`letter` | `number`). This is
what a parent report reads to show "18 of 36 characters practised" — a
single combined count across letters and numbers, not split by kind the
way `/reading`'s per-stage indicator is.

- `item_id`: the registry id, e.g. `"letter-a"`, `"number-7"` (see
  `src/modules/writing/data/*.ts`).
- `completed_at`: when the child completed it. Upserted — completing the
  same item twice keeps the first timestamp's row, mirroring
  `writingProgress.markCompleted`'s local "don't reset completedAt"
  behavior.

### `public.writing_failed_attempt_log`

One row per attempt that did **not** pass the tolerance check — not a
moderation/safety event, so deliberately its own table, same reasoning as
`reading_unmatched_transcript_log` (Phase 11). `MATCH_BAND_TOLERANCE`
(12), `MATCH_CONTAINMENT_THRESHOLD` (80) and `MATCH_COVERAGE_THRESHOLD`
(70) in `src/modules/writing/strokeMatching.ts` are a starting guess —
nobody knows in advance whether a 12-unit band is generous enough for a
5-year-old's finger on a tablet versus a mouse. After a few dozen real
attempts, this table tells you whether those numbers are too strict, too
loose, or fine, separately for whichever device/input mix shows up.

- `item_id`: which character the attempt was against.
- `containment_score` / `coverage_score`: the two computed percentages
  (0–100) from `matchTrace()` — never null, since a row here only exists
  when a match WAS computed and failed.
- `attempt_number`: `1` or `2` — logged on **both** failures, not just the
  final one (the first attempt is data too, even though the UI gives the
  child a second try).

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 12: Writing Practice (idempotent)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- writing_item_progress
-- ---------------------------------------------------------------------------
create table if not exists public.writing_item_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  item_kind text not null check (item_kind in ('letter', 'number')),
  completed_at timestamptz not null default now(),
  unique (user_id, item_id)
);

create index if not exists idx_writing_item_progress_user
  on public.writing_item_progress (user_id, item_kind);

grant select, insert, update, delete on public.writing_item_progress to authenticated;
grant all on public.writing_item_progress to service_role;

alter table public.writing_item_progress enable row level security;

drop policy if exists "own writing progress select" on public.writing_item_progress;
create policy "own writing progress select" on public.writing_item_progress
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "own writing progress insert" on public.writing_item_progress;
create policy "own writing progress insert" on public.writing_item_progress
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "own writing progress update" on public.writing_item_progress;
create policy "own writing progress update" on public.writing_item_progress
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own writing progress delete" on public.writing_item_progress;
create policy "own writing progress delete" on public.writing_item_progress
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- writing_failed_attempt_log
-- ---------------------------------------------------------------------------
create table if not exists public.writing_failed_attempt_log (
  id uuid primary key default gen_random_uuid(),
  item_id text not null,
  containment_score integer not null check (containment_score between 0 and 100),
  coverage_score integer not null check (coverage_score between 0 and 100),
  attempt_number integer not null check (attempt_number in (1, 2)),
  created_at timestamptz not null default now()
);

create index if not exists idx_writing_failed_attempt_item
  on public.writing_failed_attempt_log (item_id, created_at desc);

-- Written from the client, same as reading_unmatched_transcript_log —
-- restrict reads to service_role, allow inserts from anon + authenticated
-- so a logged-out preview session still logs data.
grant insert on public.writing_failed_attempt_log to anon, authenticated;
grant all on public.writing_failed_attempt_log to service_role;

alter table public.writing_failed_attempt_log enable row level security;

drop policy if exists "writing_failed_attempt_insert" on public.writing_failed_attempt_log;
create policy "writing_failed_attempt_insert" on public.writing_failed_attempt_log
  for insert to anon, authenticated with check (true);
```

## Notes

- Source of truth for progress is Supabase; `localStorage` is only a
  cache used for instant reads/writes during practice, same "cache-first,
  best-effort remote mirror, never blocks" convention as
  `reading_item_progress` / `roadmapProgress`. If either table hasn't
  been migrated in yet, both writes and reads fail silently and
  `/writing` keeps working entirely off the local cache.
- `writing_failed_attempt_log` is logged on every failing attempt (both
  attempt 1 and attempt 2), same "log on every non-match" convention as
  Phase 11's transcript log.
- Stroke ORDER is never graded and therefore never logged — a child who
  draws "A"'s crossbar first scores identically to one who draws it last
  (see `strokeMatching.ts`'s header comment). Only the two tolerance
  scores are recorded.
- Neither table is wired into the admin console or the parent report yet.
  Reading the "N of 36 characters" rollup into `report.tsx` and turning
  the failed-attempt log into an actual threshold-tuning pass are both
  follow-ups once there's real attempt data to look at — same status as
  Phase 11's two tables.
