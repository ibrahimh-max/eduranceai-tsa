-- Chapter 3 literacy taxonomy and completion-constraint extension.
-- Apply only after 202609120001_adaptive_engine_atomic.sql. Do not use bulk db push.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
select pg_advisory_xact_lock(hashtextextended('edurance-adaptive-schema-v1',0));
do $preflight$
begin
  if to_regprocedure('public.record_learning_attempt_v1(uuid,text,text,text,timestamp with time zone,timestamp with time zone,bigint,boolean,smallint,text,text,jsonb)') is null
    or (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname='record_learning_attempt_v1') <> 1 then
    raise exception 'Expected hardened Adaptive V1 RPC is absent or overloaded';
  end if;
  if obj_description(
      'public.record_learning_attempt_v1(uuid,text,text,text,timestamp with time zone,timestamp with time zone,bigint,boolean,smallint,text,text,jsonb)'::regprocedure,
      'pg_proc'
    ) not in (
      'edurance-adaptive-atomic-v1-20260912',
      'edurance-adaptive-chapter3-20260912',
      'edurance-adaptive-chapter3-rollback-compat-20260912'
    ) then
    raise exception 'Adaptive RPC provenance is not recognized';
  end if;
  if not exists(select 1 from pg_proc p
      where p.oid='public.record_learning_attempt_v1(uuid,text,text,text,timestamp with time zone,timestamp with time zone,bigint,boolean,smallint,text,text,jsonb)'::regprocedure
        and p.prosecdef
        and pg_get_userbyid(p.proowner)=current_user
        and p.proconfig @> array['search_path=pg_catalog, public']
        and (
          (obj_description(p.oid,'pg_proc')='edurance-adaptive-atomic-v1-20260912'
            and md5(p.prosrc)='3b6b762a935e3ab22570ead2f6cddef3')
          or (obj_description(p.oid,'pg_proc')='edurance-adaptive-chapter3-20260912'
            and md5(p.prosrc)='929025e21d02a0e0b4e7983b4d9455af')
          or (obj_description(p.oid,'pg_proc')='edurance-adaptive-chapter3-rollback-compat-20260912'
            and md5(p.prosrc)='f92d9176fead0b7baa813b6d584c42ef')
        )) then
    raise exception 'Adaptive RPC ownership/security configuration is not recognized';
  end if;
  if exists(select 1 from pg_class
      where oid in ('public.learning_attempts'::regclass,'public.student_skill_mastery'::regclass,
                    'public.reading_item_progress'::regclass,'public.writing_item_progress'::regclass)
        and not relrowsecurity) then
    raise exception 'Expected RLS is not enabled';
  end if;
  if to_regclass('public.reading_item_progress') is null
    or to_regclass('public.writing_item_progress') is null
    or not exists(select 1 from pg_constraint
      where conrelid='public.reading_item_progress'::regclass
        and conname='reading_item_progress_item_type_check' and contype='c')
    or not exists(select 1 from pg_constraint
      where conrelid='public.writing_item_progress'::regclass
        and conname='writing_item_progress_item_kind_check' and contype='c') then
    raise exception 'Expected literacy completion tables/constraints are absent';
  end if;
  if (select count(*) from pg_policy where polrelid='public.learning_attempts'::regclass) <> 1
    or (select count(*) from pg_policy where polrelid='public.student_skill_mastery'::regclass) <> 1
    or (select count(*) from pg_policy where polrelid='public.reading_item_progress'::regclass) <> 4
    or (select count(*) from pg_policy where polrelid='public.writing_item_progress'::regclass) <> 4
    or not exists(select 1 from pg_policy where polrelid='public.reading_item_progress'::regclass
      and polname in ('own reading progress select','own reading progress insert',
                      'own reading progress update','own reading progress delete')
      group by polrelid having count(*)=4)
    or not exists(select 1 from pg_policy where polrelid='public.writing_item_progress'::regclass
      and polname in ('own writing progress select','own writing progress insert',
                      'own writing progress update','own writing progress delete')
      group by polrelid having count(*)=4) then
    raise exception 'Expected ownership policies are absent or changed';
  end if;
end
$preflight$;

alter table public.reading_item_progress
  drop constraint reading_item_progress_item_type_check,
  add constraint reading_item_progress_item_type_check
    check (item_type in ('letter','number','sound','blend','word','sentence'));
alter table public.writing_item_progress
  drop constraint writing_item_progress_item_kind_check,
  add constraint writing_item_progress_item_kind_check
    check (item_kind in ('letter','number','word'));

create or replace function public.record_learning_attempt_v1(
  p_attempt_id uuid,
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
  p_metadata_json jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  authenticated_student_id uuid := auth.uid();
  inserted_count integer;
  metadata jsonb := p_metadata_json;
  event public.learning_attempts%rowtype;
  targets text[];
  latest_attempt timestamptz;
  latest_success timestamptz;
  base_score numeric;
  base_attempt_count integer;
  base_success_count integer;
  base_evidence_count integer;
  new_score numeric;
  new_attempt_count integer;
  new_success_count integer;
  new_evidence_count integer;
  new_confidence numeric;
  raw_delta numeric;
  assistance_multiplier numeric;
  delta numeric;
  speed_adjustment numeric := 0;
  quality_adjustment numeric := 0;
  containment_score numeric;
  coverage_score numeric;
  target_skill text;
  target_skill_one text;
  target_skill_two text;
  activity_id text;
  correct_choice text;
  selected_choice text;
begin
  if authenticated_student_id is null then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_attempt_id is null or p_skill_id is null or p_domain is null
    or p_activity_type is null or p_started_at is null or p_completed_at is null
    or p_attempt_number is null or p_assistance_level is null or p_outcome is null
    or jsonb_typeof(metadata) is distinct from 'object' then
    raise exception 'invalid attempt metadata' using errcode = '22023';
  end if;

  if not isfinite(p_started_at) or not isfinite(p_completed_at)
    or p_completed_at > clock_timestamp() + interval '5 minutes'
    or p_completed_at < p_started_at
    or p_attempt_number <= 0
    or (p_response_time_ms is not null and p_response_time_ms < 0) then
    raise exception 'invalid attempt timing' using errcode = '22023';
  end if;

  if (p_activity_type in (
      'reading_pronunciation','reading_discrimination','listen_and_repeat',
      'speak_symbol','choose_symbol','choose_sound','blend_word','speak_word',
      'word_choice','simple_sentence_reading'
    ) and p_domain <> 'reading')
    or (p_activity_type in (
      'writing_trace','writing_faded_guide','writing_guided_formation',
      'writing_independent_formation','writing_word_copy'
    ) and p_domain <> 'writing') then
    raise exception 'activity does not match domain' using errcode = '22023';
  end if;

  if p_assistance_level not in ('none','retry','hint','demonstration','full_support')
    or p_domain not in ('reading','writing')
    or split_part(p_skill_id,'.',1) <> p_domain
    or not (
      (p_domain='reading' and p_skill_id ~ '^reading[.](letter[.](uppercase[.][A-Z]|lowercase[.][a-z])|number[.][0-9]+|word[.]cvc[.][a-z]+|sound[.][a-z]|blend[.][a-z]+|word[.][a-z]+|fluency[.][a-z0-9-]+)$')
      or (p_domain='writing' and p_skill_id ~ '^writing[.](letter[.](uppercase[.][A-Z]|lowercase[.][a-z])|number[.][0-9]+|word[.][a-z]+)$')
    ) then
    raise exception 'invalid skill/domain/assistance' using errcode='22023';
  end if;
  if p_activity_type not in (
    'reading_pronunciation','reading_discrimination','listen_and_repeat',
    'speak_symbol','choose_symbol','choose_sound','blend_word','speak_word',
    'word_choice','simple_sentence_reading','writing_trace','writing_faded_guide',
    'writing_guided_formation','writing_independent_formation','writing_word_copy'
  ) then
    raise exception 'unsupported adaptive activity' using errcode = '22023';
  end if;
  if not (
    (p_activity_type='reading_pronunciation' and p_skill_id ~ '^reading[.](letter|number|word[.]cvc)')
    or (p_activity_type='reading_discrimination' and p_skill_id ~ '^reading[.]letter[.]lowercase[.]')
    or (p_activity_type in ('speak_symbol','choose_symbol') and p_skill_id ~ '^reading[.](letter|number)[.]')
    or (p_activity_type in ('listen_and_repeat','choose_sound') and p_skill_id ~ '^reading[.]sound[.]')
    or (p_activity_type='blend_word' and p_skill_id ~ '^reading[.]blend[.]')
    or (p_activity_type in ('speak_word','word_choice') and p_skill_id ~ '^reading[.](word[.]cvc|word)[.]')
    or (p_activity_type='simple_sentence_reading' and p_skill_id ~ '^reading[.]fluency[.]')
    or (p_activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation')
      and p_skill_id ~ '^writing[.](letter|number)[.]')
    or (p_activity_type='writing_word_copy' and p_skill_id ~ '^writing[.]word[.]')
  ) then
    raise exception 'activity does not match skill taxonomy' using errcode='22023';
  end if;

  if (p_outcome = 'independent_success' and not (
      p_success is true
      and (p_attempt_number = 1 or p_activity_type = 'reading_discrimination')
      and p_assistance_level = 'none'
    ))
    or (p_outcome = 'retry_success' and not (
      p_success is true
      and p_attempt_number > 1
      and p_assistance_level in ('retry', 'hint', 'demonstration')
    ))
    or (p_outcome = 'assisted_success' and not (
      p_success is true and p_assistance_level in ('hint', 'demonstration')
    ))
    or (p_outcome = 'incorrect' and p_success is distinct from false)
    or (p_outcome = 'fallback_completed' and not (
      p_success is false and p_assistance_level = 'full_support'
    ))
    or (p_outcome in ('unmeasured', 'technical_failure') and p_success is not null) then
    raise exception 'attempt outcome is inconsistent with evidence' using errcode = '22023';
  end if;

  if p_outcome not in (
    'independent_success',
    'assisted_success',
    'retry_success',
    'incorrect',
    'fallback_completed',
    'unmeasured',
    'technical_failure'
  ) then
    raise exception 'invalid attempt outcome' using errcode = '22023';
  end if;

  if p_activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') and p_outcome not in ('unmeasured', 'technical_failure') then
    if jsonb_typeof(metadata -> 'containmentScore') is distinct from 'number'
      or jsonb_typeof(metadata -> 'coverageScore') is distinct from 'number' then
      raise exception 'measured writing attempt requires quality evidence' using errcode = '22023';
    end if;
    containment_score := (metadata ->> 'containmentScore')::numeric;
    coverage_score := (metadata ->> 'coverageScore')::numeric;
    if containment_score not between 0 and 100 or coverage_score not between 0 and 100 then
      raise exception 'writing quality evidence is out of range' using errcode = '22023';
    end if;
  end if;

  if p_activity_type = 'reading_discrimination' then
    if coalesce(jsonb_typeof(metadata -> 'targetSkillIds'), '') <> 'array'
      or jsonb_array_length(metadata -> 'targetSkillIds') <> 2 then
      raise exception 'invalid discrimination targets' using errcode = '22023';
    end if;

    activity_id := metadata ->> 'activityId';
    correct_choice := metadata ->> 'correctChoice';
    selected_choice := metadata ->> 'selectedChoice';
    target_skill_one := metadata -> 'targetSkillIds' ->> 0;
    target_skill_two := metadata -> 'targetSkillIds' ->> 1;

    if activity_id is null or correct_choice is null or selected_choice is null
      or target_skill_one is null or target_skill_two is null then
      raise exception 'missing discrimination fields' using errcode='22023';
    end if;
    if not (
      (activity_id = 'reading.discrimination.b_d.01'
        and correct_choice = 'b'
        and target_skill_one = 'reading.letter.lowercase.b'
        and target_skill_two = 'reading.letter.lowercase.d')
      or (activity_id = 'reading.discrimination.b_d.02'
        and correct_choice = 'd'
        and target_skill_one = 'reading.letter.lowercase.b'
        and target_skill_two = 'reading.letter.lowercase.d')
      or (activity_id = 'reading.discrimination.b_p.01'
        and correct_choice = 'b'
        and target_skill_one = 'reading.letter.lowercase.b'
        and target_skill_two = 'reading.letter.lowercase.p')
      or (activity_id = 'reading.discrimination.b_p.02'
        and correct_choice = 'p'
        and target_skill_one = 'reading.letter.lowercase.b'
        and target_skill_two = 'reading.letter.lowercase.p')
      or (activity_id = 'reading.discrimination.m_n.01'
        and correct_choice = 'm'
        and target_skill_one = 'reading.letter.lowercase.m'
        and target_skill_two = 'reading.letter.lowercase.n')
      or (activity_id = 'reading.discrimination.m_n.02'
        and correct_choice = 'n'
        and target_skill_one = 'reading.letter.lowercase.m'
        and target_skill_two = 'reading.letter.lowercase.n')
    )
      or p_skill_id <> 'reading.letter.lowercase.' || correct_choice
      or selected_choice not in (
        right(target_skill_one, 1),
        right(target_skill_two, 1)
      )
      or p_success is distinct from (selected_choice = correct_choice)
      or p_assistance_level <> 'none'
      or p_outcome <> (case
        when selected_choice = correct_choice then 'independent_success'
        else 'incorrect'
      end) then
      raise exception 'invalid discrimination evidence' using errcode = '22023';
    end if;
  end if;

  -- Required metadata uses IS DISTINCT FROM TRUE so NULL never passes.
  if p_activity_type in ('reading_pronunciation','listen_and_repeat','speak_symbol','choose_symbol','choose_sound','blend_word','speak_word','word_choice','simple_sentence_reading') and (
    metadata->>'kind'='reading'
    and jsonb_typeof(metadata->'expectedText')='string'
    and length(metadata->>'expectedText')>0
    and metadata->>'provider' in ('sarvam','manual')
    and metadata ? 'transcript'
    and jsonb_typeof(metadata->'transcript') in ('string','null')
    and metadata->>'matchType' in ('match','close','no_match','unmeasured')
  ) is distinct from true then
    raise exception 'invalid reading metadata' using errcode='22023';
  end if;
  if p_activity_type in ('reading_pronunciation','listen_and_repeat','speak_symbol','choose_symbol','choose_sound','blend_word','speak_word','word_choice','simple_sentence_reading') and p_outcome not in ('unmeasured','technical_failure')
    and (jsonb_typeof(metadata->'transcript')='string'
      and metadata->>'matchType' in ('match','close','no_match')
      and p_success=(metadata->>'matchType' in ('match','close'))) is distinct from true then
    raise exception 'reading outcome mismatch' using errcode='22023';
  end if;
  if p_activity_type in ('reading_pronunciation','listen_and_repeat','speak_symbol','choose_symbol','choose_sound','blend_word','speak_word','word_choice','simple_sentence_reading') and p_outcome='unmeasured'
    and metadata->>'matchType' is distinct from 'unmeasured' then
    raise exception 'unmeasured reading mismatch' using errcode='22023';
  end if;
  if p_activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') and (
    metadata->>'kind'='writing'
    and jsonb_typeof(metadata->'usedDemonstration')='boolean'
    and metadata ?& array['containmentScore','coverageScore','strokeCount']
  ) is distinct from true then
    raise exception 'invalid writing metadata' using errcode='22023';
  end if;
  if p_activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') then
    if (jsonb_typeof(metadata->'containmentScore') in ('number','null')
      and jsonb_typeof(metadata->'coverageScore') in ('number','null')
      and jsonb_typeof(metadata->'strokeCount') in ('number','null')
    ) is distinct from true then
      raise exception 'invalid writing quality types' using errcode='22023';
    end if;
    if p_outcome not in ('technical_failure','unmeasured') and
      (jsonb_typeof(metadata->'strokeCount')='number'
        and (metadata->>'strokeCount')::numeric >= 0
        and (metadata->>'strokeCount')::numeric = trunc((metadata->>'strokeCount')::numeric)
      ) is distinct from true then
      raise exception 'invalid measured stroke count' using errcode='22023';
    end if;
  end if;
  if p_activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') and metadata->>'usedDemonstration'='true'
    and p_outcome='independent_success' then
    raise exception 'demonstration is not independent' using errcode='22023';
  end if;
  if p_activity_type in ('listen_and_repeat','speak_symbol','choose_symbol','choose_sound','blend_word','speak_word','word_choice','simple_sentence_reading') and (
    jsonb_typeof(metadata->'activityId')='string'
    and length(metadata->>'activityId')>0
    and metadata->>'learningLevel'=case
      when p_activity_type in ('speak_symbol','choose_symbol') then 'symbol_recognition'
      when p_activity_type in ('listen_and_repeat','choose_sound') then 'letter_sound'
      when p_activity_type='blend_word' then 'simple_blending'
      when p_activity_type in ('speak_word','word_choice') then 'word_recognition'
      when p_activity_type='simple_sentence_reading' then 'early_fluency'
    end
  ) is distinct from true then
    raise exception 'invalid Chapter 3 reading metadata' using errcode='22023';
  end if;
  if p_activity_type in ('writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') and (
    jsonb_typeof(metadata->'activityId')='string'
    and length(metadata->>'activityId')>0
    and metadata->>'supportLevel'=case
      when p_activity_type='writing_faded_guide' then 'faded'
      when p_activity_type='writing_guided_formation' then 'guided'
      when p_activity_type='writing_independent_formation' then 'independent'
      when p_activity_type='writing_word_copy' then 'word_copy'
    end
  ) is distinct from true then
    raise exception 'invalid Chapter 3 writing metadata' using errcode='22023';
  end if;
  if p_activity_type='writing_word_copy' and (
    jsonb_typeof(metadata->'copiedText')='string'
    and lower(metadata->>'copiedText')=split_part(p_skill_id,'.',3)
  ) is distinct from true then
    raise exception 'invalid word-copy evidence' using errcode='22023';
  end if;
  if p_activity_type='reading_discrimination' and (
    metadata->>'kind'='reading_discrimination'
    and metadata->'choices'=jsonb_build_array(right(target_skill_one,1),right(target_skill_two,1))
    and jsonb_typeof(metadata->'prompt')='string'
    and length(metadata->>'prompt')>0
  ) is distinct from true then
    raise exception 'invalid discrimination metadata' using errcode='22023';
  end if;
  -- One student lock covers absent rows and overlapping remediation skill pairs.
  -- Reject snapshot isolation so a waiter cannot replay an obsolete snapshot.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'adaptive RPC requires read committed' using errcode='25001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('adaptive-v1:' || authenticated_student_id::text,0));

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
    authenticated_student_id,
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
    metadata
  )
  on conflict (id) do nothing;

  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    return false;
  end if;

  targets := case when p_activity_type='reading_discrimination'
    then array[target_skill_one,target_skill_two] else array[p_skill_id] end;
  foreach target_skill in array targets loop
    base_score:=40; base_attempt_count:=0; base_success_count:=0; base_evidence_count:=0;
    latest_attempt:=null; latest_success:=null;
    -- Replay all immutable evidence in event-time/UUID order, including late events.
    for event in select a.* from public.learning_attempts a
      where a.student_id=authenticated_student_id and
       (a.skill_id=target_skill or (a.activity_type='reading_discrimination'
        and a.metadata_json->'targetSkillIds' @> to_jsonb(array[target_skill])))
      order by a.completed_at,a.id
    loop
      containment_score:=null; coverage_score:=null;
      if event.activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') and event.success is true then
        containment_score:=(event.metadata_json->>'containmentScore')::numeric;
        coverage_score:=(event.metadata_json->>'coverageScore')::numeric;
      end if;
      speed_adjustment:=0; quality_adjustment:=0;
      raw_delta := case event.outcome
        when 'independent_success' then 8
        when 'assisted_success' then 2
        when 'retry_success' then 4
        when 'incorrect' then -6
        when 'fallback_completed' then 0
        when 'unmeasured' then 0
        when 'technical_failure' then 0
      end;
      assistance_multiplier := case event.assistance_level
        when 'none' then 1
        when 'retry' then 0.75
        when 'hint' then 0.6
        when 'demonstration' then 0.25
        when 'full_support' then 0
        else 0
      end;

      if event.activity_type in ('reading_pronunciation','listen_and_repeat','speak_symbol','choose_symbol','choose_sound','blend_word','speak_word','word_choice','simple_sentence_reading') and event.success is true
        and event.response_time_ms is not null then
        speed_adjustment := case
          when event.response_time_ms <= 5000 then 1.5
          when event.response_time_ms > 8000 then -1.5
          else 0
        end;
      end if;

      if event.activity_type in ('writing_trace','writing_faded_guide','writing_guided_formation','writing_independent_formation','writing_word_copy') and event.success is true then
        quality_adjustment := case
          when (containment_score + coverage_score) / 2 >= 92 then 2
          when (containment_score + coverage_score) / 2 >= 82 then 1
          when (containment_score + coverage_score) / 2 < 75 then -1
          else 0
        end;
      end if;

      delta := raw_delta * case when raw_delta > 0 then assistance_multiplier else 1 end
        + speed_adjustment
        + quality_adjustment * assistance_multiplier;

      if delta > 0 then
        delta := delta * greatest(0.25, least(1, 1 - base_score / 140));
      elsif delta < 0 then
        delta := delta * greatest(0.5, least(1, 0.5 + base_score / 200));
      end if;

      new_evidence_count := base_evidence_count + case
        when event.outcome in ('technical_failure', 'unmeasured') then 0
        when event.success is not null then 1
        else 0
      end;
      new_attempt_count := base_attempt_count + 1;
      new_success_count := base_success_count + case when event.success is true then 1 else 0 end;
      new_score := round(greatest(0, least(100, base_score + delta)), 2);
      new_confidence := round(least(1, new_evidence_count::numeric / 10), 2);

      if event.activity_type='reading_discrimination' then
        new_score:=round(greatest(0,least(100,base_score+case when event.success then 2 else -1 end)),2);
      end if;
      base_score:=new_score; base_attempt_count:=new_attempt_count;
      base_success_count:=new_success_count; base_evidence_count:=new_evidence_count;
      latest_attempt:=event.completed_at;
      if event.success is true then latest_success:=event.completed_at; end if;
    end loop;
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
      authenticated_student_id,
      target_skill,
      p_domain,
      new_score,
      new_attempt_count,
      new_success_count,
      new_evidence_count,
      new_confidence,
      latest_attempt,
      latest_success,
      clock_timestamp()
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
      updated_at = greatest(excluded.updated_at, student_skill_mastery.updated_at + interval '1 microsecond');
  end loop;

  return true;
end;
$$;

revoke all on function public.record_learning_attempt_v1(
  uuid, text, text, text, timestamptz, timestamptz, bigint, boolean,
  smallint, text, text, jsonb
) from public, anon;
grant execute on function public.record_learning_attempt_v1(
  uuid, text, text, text, timestamptz, timestamptz, bigint, boolean,
  smallint, text, text, jsonb
) to authenticated;
comment on function public.record_learning_attempt_v1(uuid,text,text,text,timestamptz,timestamptz,bigint,boolean,smallint,text,text,jsonb)
  is 'edurance-adaptive-chapter3-20260912';
commit;
