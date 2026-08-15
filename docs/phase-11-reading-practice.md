# Phase 11 — Reading Practice

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What ships

Two independent tables for the new `/reading` feature (letters → numbers →
simple words, for early learners). Neither touches any existing table.

### `public.reading_item_progress`

One row per (parent account, reading item) the child has completed —
mirrors `roadmap_concept_progress`'s shape (Phase 7). This is what a
parent report reads to show "14 of 26 letters completed": cross-device,
not just whatever's in this browser's `localStorage`.

- `item_id`: the registry id, e.g. `"letter-a"`, `"number-7"`, `"word-cat"`
  (see `src/modules/reading/data/*.ts`).
- `item_type`: `letter` | `number` | `word` — lets a report query "how
  many letters" without joining back to the content registry.
- `completed_at`: when the child completed it. Upserted, not inserted —
  completing the same item twice keeps the first timestamp's row and just
  refreshes it, mirroring `roadmapProgress.markCompleted`'s "don't reset
  completedAt" local behavior.

### `public.reading_unmatched_transcript_log`

One row per pronunciation attempt where Sarvam returned a transcript that
didn't match the target item — not a moderation/safety event, so it's
deliberately **not** written into `moderation_log`; it exists purely to
collect real data. `acceptedTranscripts` in the content registry is a
starting guess (see `src/modules/reading/types.ts`'s doc comment) — after
enough real attempts, add the actual variants children's voices produce
here rather than continuing to guess.

- `item_id`: which registry item the attempt was against.
- `transcript`: the raw (non-matching) transcript, exactly as Sarvam
  returned it. Never null — a failed/unconfigured API call has no
  transcript to log, so that case never reaches this table (see
  `src/lib/readingSpeech.functions.ts` and `src/routes/reading.tsx`).

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 11: Reading Practice (idempotent)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- reading_item_progress
-- ---------------------------------------------------------------------------
create table if not exists public.reading_item_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  item_type text not null check (item_type in ('letter', 'number', 'word')),
  completed_at timestamptz not null default now(),
  unique (user_id, item_id)
);

create index if not exists idx_reading_item_progress_user
  on public.reading_item_progress (user_id, item_type);

grant select, insert, update, delete on public.reading_item_progress to authenticated;
grant all on public.reading_item_progress to service_role;

alter table public.reading_item_progress enable row level security;

drop policy if exists "own reading progress select" on public.reading_item_progress;
create policy "own reading progress select" on public.reading_item_progress
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "own reading progress insert" on public.reading_item_progress;
create policy "own reading progress insert" on public.reading_item_progress
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "own reading progress update" on public.reading_item_progress;
create policy "own reading progress update" on public.reading_item_progress
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own reading progress delete" on public.reading_item_progress;
create policy "own reading progress delete" on public.reading_item_progress
  for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- reading_unmatched_transcript_log
-- ---------------------------------------------------------------------------
create table if not exists public.reading_unmatched_transcript_log (
  id uuid primary key default gen_random_uuid(),
  item_id text not null,
  transcript text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_reading_unmatched_transcript_item
  on public.reading_unmatched_transcript_log (item_id, created_at desc);

-- Written from the client using the signed-in parent's session, same as
-- moderation_log — restrict reads to service_role, allow inserts from
-- anon + authenticated so a logged-out preview session still logs data.
grant insert on public.reading_unmatched_transcript_log to anon, authenticated;
grant all on public.reading_unmatched_transcript_log to service_role;

alter table public.reading_unmatched_transcript_log enable row level security;

drop policy if exists "reading_unmatched_transcript_insert" on public.reading_unmatched_transcript_log;
create policy "reading_unmatched_transcript_insert" on public.reading_unmatched_transcript_log
  for insert to anon, authenticated with check (true);
```

## Notes

- Source of truth for progress is Supabase; `localStorage` is only a cache
  used for instant reads/writes during practice, same "cache-first, best-
  effort remote mirror, never blocks" convention as
  `roadmapProgress`/`mriStorage`. If either table hasn't been migrated in
  yet, both writes and reads fail silently and `/reading` keeps working
  entirely off the local cache.
- `reading_unmatched_transcript_log` is logged on **every** non-matching
  transcript, not just the final one before "Let's say it together" — the
  first attempt is data too, even though the UI gives the child a second
  try.
- Neither table is wired into the admin console or the parent report yet.
  Reading the "N of 26 letters" rollup into `report.tsx` (or a dedicated
  reading-progress card) and turning the transcript log into an actual
  `acceptedTranscripts` update pass are both follow-ups once there's real
  attempt data to look at.
- `SARVAM_API_KEY` is a server-side secret (`process.env.SARVAM_API_KEY`
  inside `src/lib/readingSpeech.functions.ts`), set the same way
  `LOVABLE_API_KEY` already is for this project — locally via a gitignored
  `.dev.vars` file, in production via `wrangler secret put
  SARVAM_API_KEY`. It is entirely optional: every code path degrades to
  "listen, tap I said it, advance" when it's absent, per the feature spec.
