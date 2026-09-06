-- Adaptive Learning Engine V1
-- This migration is intentionally additive: it does not alter or backfill the
-- legacy reading_item_progress or writing_item_progress tables. Historical
-- completion cannot safely be interpreted as mastery because old completions
-- include assisted and technical-fallback paths.

create table if not exists public.learning_attempts (
  id uuid primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  skill_id text not null,
  domain text not null check (domain in ('reading', 'writing', 'math')),
  activity_type text not null,
  started_at timestamptz not null,
  completed_at timestamptz not null,
  response_time_ms bigint check (response_time_ms is null or response_time_ms >= 0),
  success boolean,
  attempt_number smallint not null check (attempt_number > 0),
  assistance_level text not null check (
    assistance_level in ('none', 'retry', 'hint', 'demonstration', 'full_support')
  ),
  outcome text not null check (
    outcome in (
      'independent_success',
      'assisted_success',
      'retry_success',
      'incorrect',
      'fallback_completed',
      'unmeasured',
      'technical_failure'
    )
  ),
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint learning_attempts_time_order check (completed_at >= started_at),
  constraint learning_attempts_metadata_object check (jsonb_typeof(metadata_json) = 'object')
);

create index if not exists learning_attempts_student_completed_idx
  on public.learning_attempts (student_id, completed_at desc);
create index if not exists learning_attempts_student_skill_idx
  on public.learning_attempts (student_id, skill_id, completed_at desc);
create index if not exists learning_attempts_student_domain_idx
  on public.learning_attempts (student_id, domain, completed_at desc);

create table if not exists public.student_skill_mastery (
  student_id uuid not null references auth.users(id) on delete cascade,
  skill_id text not null,
  domain text not null check (domain in ('reading', 'writing', 'math')),
  mastery_score numeric(5,2) not null check (mastery_score between 0 and 100),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  successful_attempt_count integer not null default 0 check (successful_attempt_count >= 0),
  evidence_count integer not null default 0 check (evidence_count >= 0),
  confidence numeric(4,3) not null default 0 check (confidence between 0 and 1),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (student_id, skill_id),
  constraint student_skill_mastery_success_count check (
    successful_attempt_count <= attempt_count
  ),
  constraint student_skill_mastery_evidence_count check (
    evidence_count <= attempt_count
  )
);

create index if not exists student_skill_mastery_student_domain_idx
  on public.student_skill_mastery (student_id, domain, mastery_score);

alter table public.learning_attempts enable row level security;
alter table public.student_skill_mastery enable row level security;

-- Attempts are immutable to application clients. Authenticated users may read
-- only their own history. Writes happen through the transactional RPC below.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'learning_attempts'
      and policyname = 'learning_attempts_select_own'
  ) then
    create policy learning_attempts_select_own
      on public.learning_attempts
      for select
      to authenticated
      using (student_id = (select auth.uid()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'student_skill_mastery'
      and policyname = 'student_skill_mastery_select_own'
  ) then
    create policy student_skill_mastery_select_own
      on public.student_skill_mastery
      for select
      to authenticated
      using (student_id = (select auth.uid()));
  end if;
end
$$;

revoke insert, update, delete on public.learning_attempts from anon, authenticated;
revoke insert, update, delete on public.student_skill_mastery from anon, authenticated;
grant select on public.learning_attempts to authenticated;
grant select on public.student_skill_mastery to authenticated;

-- One RPC commits the immutable attempt and latest mastery atomically. The
-- UUID makes retries idempotent: a duplicate attempt returns false and cannot
-- apply its mastery update twice. SECURITY DEFINER is constrained by an exact
-- auth.uid() check and a fixed search_path.
create or replace function public.record_learning_attempt_v1(
  p_attempt_id uuid,
  p_student_id uuid,
  p_skill_id text,
  p_domain text,
  p_activity_type text,
  p_started_at timestamptz,
  p_completed_at timestamptz,
  p_response_time_ms bigint,
  p_success boolean,
  p_attempt_number smallint,
  p_assistance_level text,
  p_outcome text,
  p_metadata_json jsonb,
  p_mastery_score numeric,
  p_attempt_count integer,
  p_successful_attempt_count integer,
  p_evidence_count integer,
  p_confidence numeric,
  p_last_attempt_at timestamptz,
  p_last_success_at timestamptz,
  p_mastery_updated_at timestamptz,
  p_related_masteries jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer;
  related_mastery record;
begin
  if auth.uid() is null or auth.uid() <> p_student_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  insert into public.learning_attempts (
    id,
    student_id,
    skill_id,
    domain,
    activity_type,
    started_at,
    completed_at,
    response_time_ms,
    success,
    attempt_number,
    assistance_level,
    outcome,
    metadata_json
  ) values (
    p_attempt_id,
    p_student_id,
    p_skill_id,
    p_domain,
    p_activity_type,
    p_started_at,
    p_completed_at,
    p_response_time_ms,
    p_success,
    p_attempt_number,
    p_assistance_level,
    p_outcome,
    coalesce(p_metadata_json, '{}'::jsonb)
  )
  on conflict (id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return false;
  end if;

  insert into public.student_skill_mastery (
    student_id,
    skill_id,
    domain,
    mastery_score,
    attempt_count,
    successful_attempt_count,
    evidence_count,
    confidence,
    last_attempt_at,
    last_success_at,
    updated_at
  ) values (
    p_student_id,
    p_skill_id,
    p_domain,
    p_mastery_score,
    p_attempt_count,
    p_successful_attempt_count,
    p_evidence_count,
    p_confidence,
    p_last_attempt_at,
    p_last_success_at,
    p_mastery_updated_at
  )
  on conflict (student_id, skill_id) do update set
    domain = excluded.domain,
    mastery_score = excluded.mastery_score,
    attempt_count = excluded.attempt_count,
    successful_attempt_count = excluded.successful_attempt_count,
    evidence_count = excluded.evidence_count,
    confidence = excluded.confidence,
    last_attempt_at = excluded.last_attempt_at,
    last_success_at = excluded.last_success_at,
    updated_at = excluded.updated_at
  where excluded.updated_at >= student_skill_mastery.updated_at;

  if jsonb_typeof(coalesce(p_related_masteries, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_related_masteries, '[]'::jsonb)) > 2 then
    raise exception 'invalid related mastery payload' using errcode = '22023';
  end if;

  for related_mastery in
    select *
    from jsonb_to_recordset(coalesce(p_related_masteries, '[]'::jsonb)) as related(
      skill_id text,
      domain text,
      mastery_score numeric,
      attempt_count integer,
      successful_attempt_count integer,
      evidence_count integer,
      confidence numeric,
      last_attempt_at timestamptz,
      last_success_at timestamptz,
      updated_at timestamptz
    )
  loop
    if related_mastery.skill_id is null
      or related_mastery.domain <> p_domain
      or related_mastery.updated_at is null then
      raise exception 'invalid related mastery row' using errcode = '22023';
    end if;

    insert into public.student_skill_mastery (
      student_id,
      skill_id,
      domain,
      mastery_score,
      attempt_count,
      successful_attempt_count,
      evidence_count,
      confidence,
      last_attempt_at,
      last_success_at,
      updated_at
    ) values (
      p_student_id,
      related_mastery.skill_id,
      related_mastery.domain,
      related_mastery.mastery_score,
      related_mastery.attempt_count,
      related_mastery.successful_attempt_count,
      related_mastery.evidence_count,
      related_mastery.confidence,
      related_mastery.last_attempt_at,
      related_mastery.last_success_at,
      related_mastery.updated_at
    )
    on conflict (student_id, skill_id) do update set
      domain = excluded.domain,
      mastery_score = excluded.mastery_score,
      attempt_count = excluded.attempt_count,
      successful_attempt_count = excluded.successful_attempt_count,
      evidence_count = excluded.evidence_count,
      confidence = excluded.confidence,
      last_attempt_at = excluded.last_attempt_at,
      last_success_at = excluded.last_success_at,
      updated_at = excluded.updated_at
    where excluded.updated_at >= student_skill_mastery.updated_at;
  end loop;

  return true;
end;
$$;

revoke all on function public.record_learning_attempt_v1(
  uuid, uuid, text, text, text, timestamptz, timestamptz, bigint, boolean,
  smallint, text, text, jsonb, numeric, integer, integer, integer, numeric,
  timestamptz, timestamptz, timestamptz, jsonb
) from public, anon;
grant execute on function public.record_learning_attempt_v1(
  uuid, uuid, text, text, text, timestamptz, timestamptz, bigint, boolean,
  smallint, text, text, jsonb, numeric, integer, integer, integer, numeric,
  timestamptz, timestamptz, timestamptz, jsonb
) to authenticated;
