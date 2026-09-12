-- Roll back ONLY a fresh installation created by the paired atomic migration.
-- Empty tables only; preserve evidence by aborting if any adaptive rows exist.
-- Never CASCADE. External dependencies abort the entire transaction.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
select pg_advisory_xact_lock(hashtextextended('edurance-adaptive-schema-v1',0));
do $rollback$
declare
  relation_name text;
  function_oid oid := to_regprocedure('public.record_learning_attempt_v1(uuid,text,text,text,timestamptz,timestamptz,bigint,boolean,smallint,text,text,jsonb)');
begin
  if to_regclass('public.learning_attempts') is null
    and to_regclass('public.student_skill_mastery') is null
    and function_oid is null then
    return; -- repeat after a successful rollback is a no-op
  end if;
  if to_regclass('public.learning_attempts') is null
    or to_regclass('public.student_skill_mastery') is null
    or function_oid is null then
    raise exception 'Partial/unrecognized installation; manual recovery review required';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='record_learning_attempt_v1' and p.oid<>function_oid)
    or obj_description(function_oid,'pg_proc') is distinct from 'edurance-adaptive-atomic-v1-20260912'
    or (select pg_get_userbyid(proowner) from pg_proc where oid=function_oid) <> current_user then
    raise exception 'Unrecognized RPC or owner; refusing rollback';
  end if;
  foreach relation_name in array array['learning_attempts','student_skill_mastery'] loop
    if obj_description(to_regclass('public.'||relation_name),'pg_class')
        is distinct from 'edurance-adaptive-atomic-v1-20260912'
      or (select pg_get_userbyid(relowner) from pg_class where oid=to_regclass('public.'||relation_name)) <> current_user then
      raise exception 'Unrecognized adaptive table or owner; refusing rollback';
    end if;
  end loop;
  -- Prevent a concurrent RPC from adding evidence between the check and DROP.
  execute 'lock table public.learning_attempts, public.student_skill_mastery in access exclusive mode';
  if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=function_oid)
      is distinct from '3b6b762a935e3ab22570ead2f6cddef3' then
    raise exception 'Adaptive RPC definition changed; refusing rollback';
  end if;
  if (select count(*) from pg_indexes where schemaname='public'
      and tablename in ('learning_attempts','student_skill_mastery')) <> 6
    or exists(select 1 from pg_indexes where schemaname='public'
      and tablename in ('learning_attempts','student_skill_mastery')
      and indexname not in ('learning_attempts_pkey','student_skill_mastery_pkey',
        'learning_attempts_student_completed_idx','learning_attempts_student_skill_idx',
        'learning_attempts_student_domain_idx','student_skill_mastery_student_domain_idx'))
    or (select count(*) from pg_policies where schemaname='public'
      and tablename in ('learning_attempts','student_skill_mastery')) <> 2
    or exists(select 1 from pg_policies where schemaname='public'
      and tablename in ('learning_attempts','student_skill_mastery')
      and policyname not in ('learning_attempts_select_own','student_skill_mastery_select_own')) then
    raise exception 'Adaptive policies/indexes changed; review rollback scope';
  end if;
  if exists(select 1 from public.learning_attempts) or exists(select 1 from public.student_skill_mastery) then
    raise exception 'Adaptive data exists; export/preserve evidence and review recovery first';
  end if;
  if exists(select 1 from pg_trigger where tgrelid in (
    'public.learning_attempts'::regclass,'public.student_skill_mastery'::regclass) and not tgisinternal) then
    raise exception 'Unexpected adaptive trigger; review dependencies before rollback';
  end if;
  execute 'drop function public.record_learning_attempt_v1(uuid,text,text,text,timestamptz,timestamptz,bigint,boolean,smallint,text,text,jsonb) restrict';
  -- Table-owned indexes, constraints, policies and grants are removed with their tables.
  execute 'drop table public.student_skill_mastery restrict';
  execute 'drop table public.learning_attempts restrict';
end
$rollback$;
commit;
