-- Authorized founder-account DB-role smoke test, not a browser login test.
-- Four evidence rows only; assertions abort all smoke writes on failure.
begin;
set local statement_timeout='15s';
set local lock_timeout='5s';
select set_config('request.jwt.claim.sub','34498622-14e9-4603-baaf-c4851d7a7eb0',true);
set local role authenticated;
do $smoke$
declare
  attempt_id uuid := '8d117d0f-2dbe-414a-b936-742bb7a4cc01';
  skill text := 'reading.letter.lowercase.a';
  stamp timestamptz := clock_timestamp() - interval '10 seconds';
  evidence jsonb := '{"kind":"reading","expectedText":"a","provider":"manual","transcript":"a","matchType":"match","smokeTest":"production-20260912"}';
  score numeric;
  before_count integer;
  success_count integer;
  saved public.student_skill_mastery%rowtype;
  outcome_name text;
  result boolean;
  event_id uuid;
begin
  if auth.uid() is distinct from '34498622-14e9-4603-baaf-c4851d7a7eb0'::uuid then raise exception 'wrong test owner'; end if;
  if exists(select 1 from public.learning_attempts where metadata_json->>'smokeTest'='production-20260912') then raise exception 'Smoke already executed; do not repeat'; end if;
  select coalesce(max(attempt_count),0) into before_count from public.student_skill_mastery where skill_id=skill;
  result := public.record_learning_attempt_v1(attempt_id,skill,'reading','reading_pronunciation',stamp-interval '6 seconds',stamp,6000::bigint,true,1::smallint,'none','independent_success',evidence);
  if result is distinct from true then raise exception 'Reading not inserted'; end if;
  select * into strict saved from public.student_skill_mastery where skill_id=skill;
  if saved.attempt_count<>before_count+1 then raise exception 'Mastery count mismatch'; end if;
  if not exists(select 1 from public.learning_attempts where id=attempt_id and student_id=auth.uid()) then raise exception 'Attempt missing'; end if;
  score:=saved.mastery_score; success_count:=saved.successful_attempt_count;
  result := public.record_learning_attempt_v1(attempt_id,skill,'reading','reading_pronunciation',stamp-interval '6 seconds',stamp,6000::bigint,true,1::smallint,'none','independent_success',evidence);
  if result is distinct from false then raise exception 'Duplicate accepted'; end if;
  if not exists(select 1 from public.student_skill_mastery where skill_id=skill and mastery_score=score and attempt_count=before_count+1) then raise exception 'Duplicate inflated mastery'; end if;
  foreach outcome_name in array array['technical_failure','fallback_completed','unmeasured'] loop
    event_id := case outcome_name when 'technical_failure' then '8d117d0f-2dbe-414a-b936-742bb7a4cc02'::uuid when 'fallback_completed' then '8d117d0f-2dbe-414a-b936-742bb7a4cc03'::uuid else '8d117d0f-2dbe-414a-b936-742bb7a4cc04'::uuid end;
    evidence:=jsonb_build_object('kind','reading','expectedText','a','provider','manual','transcript',case when outcome_name='fallback_completed' then 'x' else null end,'matchType',case when outcome_name='fallback_completed' then 'no_match' else 'unmeasured' end,'smokeTest','production-20260912');
    result:=public.record_learning_attempt_v1(event_id,skill,'reading','reading_pronunciation',stamp,clock_timestamp(),null::bigint,case when outcome_name='fallback_completed' then false else null::boolean end,1::smallint,case when outcome_name='fallback_completed' then 'full_support' else 'none' end,outcome_name,evidence);
    if result is distinct from true then raise exception 'Neutral attempt not inserted'; end if;
    if not exists(select 1 from public.student_skill_mastery where skill_id=skill and mastery_score=score and successful_attempt_count=success_count) then raise exception 'Neutral outcome changed mastery'; end if;
  end loop;
  -- Privilege denial is checked without inserting any additional data.
  begin
    update public.student_skill_mastery set mastery_score=100 where false;
    raise exception 'Unsafe direct update allowed';
  exception when insufficient_privilege then null;
  end;
end
$smoke$;
commit;
