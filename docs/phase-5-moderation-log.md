# Phase 5 — Moderation event logging

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What ships

`public.moderation_log` — one row per moderation rejection from either AI
teaching server function (`src/lib/lesson.functions.ts`,
`src/lib/doubt.functions.ts`), on either side of the call:

- `source`: `lesson` (generated lesson content rejected), `doubt_output`
  (generated doubt answer rejected), or `doubt_input` (the student's typed
  question itself was blocked before ever reaching the model).
- `reason`: the `ModerationReason` from `moderation.ts` that triggered —
  `profanity`, `sexual_content`, `self_harm`, `violence`, `contact_info`,
  `unsafe_markup`, `too_long`, `empty`, etc.
- `priority`: `high` for `doubt_input` rejections (a student's own words
  raised a flag — this needs a human's eyes sooner), `normal` otherwise.
- `student_input` / `raw_output`: whichever side triggered the rejection.
  Both are nullable — an input-side block has no model output yet; a
  lesson rejection has no student input.

This is the record you'd pull if a parent or school ever asks what
safeguards exist, and the signal for whether a prompt is producing unsafe
output at the source (a prompt problem) versus the filter just doing its
job on otherwise-rare bad luck.

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 5: Moderation event logging (idempotent)
-- =============================================================================

create table if not exists public.moderation_log (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('lesson', 'doubt_output', 'doubt_input')),
  reason text not null,
  priority text not null default 'normal' check (priority in ('normal', 'high')),
  concept_id text,
  student_input text,
  raw_output text,
  created_at timestamptz not null default now()
);

create index if not exists idx_moderation_log_created
  on public.moderation_log (created_at desc);

create index if not exists idx_moderation_log_priority
  on public.moderation_log (priority, created_at desc)
  where priority = 'high';

-- Written from inside a server function using the anon key (no end-user
-- session exists in that context) — allow inserts from anon + authenticated,
-- restrict reads to service_role since rows can contain flagged raw text
-- (profanity, self-harm language) that shouldn't be casually queryable.
grant insert on public.moderation_log to anon, authenticated;
grant all on public.moderation_log to service_role;

alter table public.moderation_log enable row level security;

drop policy if exists "moderation_log_insert" on public.moderation_log;
create policy "moderation_log_insert" on public.moderation_log
  for insert to anon, authenticated with check (true);
```

## Notes

- Written by `src/modules/shared/moderationLog.ts`, called from both
  `lesson.functions.ts` and `doubt.functions.ts` on every moderation
  rejection — never on a pass.
- Every rejection is also logged to the server console
  (`console.error("[moderation]", ...)`) regardless of whether this table
  exists yet — that path has no dependency on this migration or on
  Supabase being reachable, so nothing is ever silently lost even before
  you apply this SQL.
- The admin console's "Moderation Log" screen does **not** read this table
  yet — it ships with in-memory seed data only, consistent with every
  other admin screen and with the "Flagged Attempts" screen from
  Phase 4. Wiring it to live Supabase data is a follow-up.
