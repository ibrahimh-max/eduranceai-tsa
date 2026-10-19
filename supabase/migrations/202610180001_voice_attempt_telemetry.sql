-- Voice attempt telemetry: lets src/modules/reading/transcriptLog.ts
-- (insertVoiceAttemptRow) store one structured row per spoken attempt in the
-- existing reading_unmatched_transcript_log table. See
-- docs/VOICE_TELEMETRY_MIGRATION.md for the row contents and what is never
-- stored (no audio, no learner id or name).
--
-- Idempotent: safe to run on a database that already has the table (it is only
-- defined in supabase/backups/pre-adaptive-2026-09-12/schema.sql, never in a
-- migration, so production may or may not have it), and safe to run twice.
-- Purely additive: existing rows and the existing writer
-- (recordUnmatchedTranscript) are unaffected.
--
-- NOT APPLIED by this commit. Review, then apply deliberately.

-- 1. The table, exactly as in the schema backup, if it is missing.
create table if not exists public.reading_unmatched_transcript_log (
  id uuid default gen_random_uuid() not null,
  item_id text not null,
  transcript text not null,
  created_at timestamp with time zone default now() not null,
  constraint reading_unmatched_transcript_log_pkey primary key (id)
);

create index if not exists idx_reading_unmatched_transcript_item
  on public.reading_unmatched_transcript_log (item_id, created_at desc);

-- 2. Same access model as the backup: anyone (anon or signed in) may INSERT;
--    no SELECT policy, so the browser can write but never read rows back.
alter table public.reading_unmatched_transcript_log enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'reading_unmatched_transcript_log'
      and policyname = 'reading_unmatched_transcript_insert'
  ) then
    create policy reading_unmatched_transcript_insert
      on public.reading_unmatched_transcript_log
      for insert
      to authenticated, anon
      with check (true);
  end if;
end
$$;

grant insert on table public.reading_unmatched_transcript_log to anon, authenticated;

-- 3. The telemetry columns.
alter table public.reading_unmatched_transcript_log
  add column if not exists event_type text,
  add column if not exists telemetry jsonb;

-- Telemetry rows for attempts that never produced a transcript have none.
alter table public.reading_unmatched_transcript_log
  alter column transcript drop not null;

-- 4. Cheap "every server_config failure this week" queries. The diagnostics
--    page's test rows carry telemetry.test = true; filter them with
--    (telemetry ->> 'test') is distinct from 'true'.
create index if not exists idx_voice_attempt_failure_class
  on public.reading_unmatched_transcript_log ((telemetry ->> 'failureClass'), created_at desc)
  where event_type = 'voice_attempt';
