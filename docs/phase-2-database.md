# Phase 2 — Production Database Architecture

Apply this SQL in your Supabase project's **SQL Editor** (Dashboard →
SQL → New query → Run). It is idempotent and preserves every Phase 1 row.

## What ships

Normalized schema anchored to `auth.users`, UUID PKs everywhere, FK cascades,
indexes on hot paths, RLS on every user-scoped table, GRANTs for the Data API,
and `updated_at` triggers.

### Content hierarchy (global, read-only for users)
- `subjects` → `chapters` → `concepts` → `question_bank`
- `lectures` (per concept)

### Identity
- `student_profiles` (Phase 1 — kept compatible; adds `updated_at` trigger)
- `parent_profiles` (future-ready)
- `parent_student_links` (many-to-many, parent-managed)

### Diagnostic
- `diagnostic_attempts` (Phase 1 — extended with `updated_at`)
- `diagnostic_answers`  (Phase 1 — unchanged)
- `diagnostic_reports`  (Phase 1 — unchanged)
- `learning_plans`      (Phase 1 — unchanged)

### Learning + assessment
- `teaching_progress` (per-lesson state, XP/coins/time)
- `assessment_attempts` + `assessment_answers`
- `student_progress` (per-concept mastery rollup)
- `learning_history` (event log for analytics + parent reports)

### RLS model
- Content tables: `SELECT` for `anon` + `authenticated`; writes only via
  `service_role`.
- All user tables: `user_id = auth.uid()` for select/insert/update/delete.
- `parent_student_links`: parent manages the link; either linked party can
  read it.

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 2: Production Database Architecture (idempotent)
-- =============================================================================

create extension if not exists pgcrypto;

create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

-- ---------- 1. CONTENT HIERARCHY ----------
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  icon text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  board text not null,
  grade int  not null,
  slug text not null,
  name text not null,
  summary text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, board, grade, slug)
);
create index if not exists idx_chapters_subject_grade
  on public.chapters (subject_id, board, grade);

create table if not exists public.concepts (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  board text not null,
  grade int  not null,
  slug text not null,
  name text not null,
  learning_objective text,
  difficulty text not null default 'medium'
    check (difficulty in ('easy','medium','hard')),
  estimated_teaching_min int not null default 10,
  prerequisite_concept_ids uuid[] not null default '{}',
  bloom_levels text[] not null default array['remember','understand','apply'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chapter_id, slug)
);
create index if not exists idx_concepts_subject on public.concepts (subject_id);
create index if not exists idx_concepts_board_grade on public.concepts (board, grade);

create table if not exists public.question_bank (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.concepts(id) on delete cascade,
  bloom text not null check (bloom in ('remember','understand','apply','analyze','evaluate','create')),
  difficulty text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  type text not null check (type in ('mcq','true_false','drag_drop','match','sort','order','image')),
  prompt text not null,
  options jsonb,
  correct_answer jsonb not null,
  explanation text,
  estimated_time_sec int not null default 30,
  tags text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_qbank_concept       on public.question_bank (concept_id);
create index if not exists idx_qbank_concept_bloom on public.question_bank (concept_id, bloom);
create index if not exists idx_qbank_active        on public.question_bank (is_active) where is_active;

create table if not exists public.lectures (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.concepts(id) on delete cascade,
  title text not null,
  duration_min int not null default 8,
  video_url text,
  learning_outcomes jsonb not null default '[]'::jsonb,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_lectures_concept on public.lectures (concept_id);

-- ---------- 2. STUDENT PROFILES (Phase 1 compatible) ----------
create table if not exists public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  age int,
  school text,
  grade int not null,
  board text not null,
  avatar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.student_profiles
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
create index if not exists idx_student_profiles_user on public.student_profiles (user_id);

drop trigger if exists trg_student_profiles_updated on public.student_profiles;
create trigger trg_student_profiles_updated
  before update on public.student_profiles
  for each row execute function public.tg_set_updated_at();

-- ---------- 3. PARENT ACCOUNTS + LINKS ----------
create table if not exists public.parent_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  whatsapp_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_parent_profiles_user on public.parent_profiles (user_id);

drop trigger if exists trg_parent_profiles_updated on public.parent_profiles;
create trigger trg_parent_profiles_updated
  before update on public.parent_profiles
  for each row execute function public.tg_set_updated_at();

create table if not exists public.parent_student_links (
  id uuid primary key default gen_random_uuid(),
  parent_user_id  uuid not null references auth.users(id) on delete cascade,
  student_user_id uuid not null references auth.users(id) on delete cascade,
  relationship text not null default 'parent',
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  unique (parent_user_id, student_user_id)
);
create index if not exists idx_psl_parent  on public.parent_student_links (parent_user_id);
create index if not exists idx_psl_student on public.parent_student_links (student_user_id);

-- ---------- 4. DIAGNOSTIC (Phase 1) ----------
create table if not exists public.diagnostic_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  board text not null,
  grade int  not null,
  status text not null default 'in_progress'
    check (status in ('in_progress','completed','abandoned')),
  started_at   timestamptz not null default now(),
  completed_at timestamptz,
  duration_sec int,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.diagnostic_attempts
  add column if not exists updated_at timestamptz not null default now();
create index if not exists idx_diag_attempts_user      on public.diagnostic_attempts (user_id);
create index if not exists idx_diag_attempts_status    on public.diagnostic_attempts (user_id, status);
create index if not exists idx_diag_attempts_completed on public.diagnostic_attempts (user_id, completed_at desc);

drop trigger if exists trg_diag_attempts_updated on public.diagnostic_attempts;
create trigger trg_diag_attempts_updated
  before update on public.diagnostic_attempts
  for each row execute function public.tg_set_updated_at();

create table if not exists public.diagnostic_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.diagnostic_attempts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  subject text not null,
  concept text,
  selected_answer text,
  correct_answer  text not null,
  is_correct boolean not null,
  created_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index if not exists idx_diag_answers_attempt on public.diagnostic_answers (attempt_id);
create index if not exists idx_diag_answers_user    on public.diagnostic_answers (user_id);

-- ---------- 5. REPORTS + LEARNING PLANS ----------
create table if not exists public.diagnostic_reports (
  id uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid references public.diagnostic_attempts(id) on delete set null,
  overall_score   int  not null,
  subject_scores  jsonb not null,
  strong_concepts jsonb not null,
  weak_concepts   jsonb not null,
  summary text not null,
  data jsonb not null,
  generated_at timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index if not exists idx_reports_user     on public.diagnostic_reports (user_id);
create index if not exists idx_reports_user_gen on public.diagnostic_reports (user_id, generated_at desc);

create table if not exists public.learning_plans (
  id uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  report_id uuid references public.diagnostic_reports(id) on delete cascade,
  recommended_minutes int not null,
  weak_concepts jsonb not null,
  activities    jsonb not null,
  weekly_plan   jsonb not null,
  data          jsonb not null,
  generated_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index if not exists idx_plans_user     on public.learning_plans (user_id);
create index if not exists idx_plans_user_gen on public.learning_plans (user_id, generated_at desc);
create index if not exists idx_plans_report   on public.learning_plans (report_id);

-- ---------- 6. TEACHING PROGRESS ----------
create table if not exists public.teaching_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.learning_plans(id) on delete set null,
  concept_id uuid references public.concepts(id) on delete set null,
  concept_key text,
  lesson_key  text,
  status text not null default 'locked'
    check (status in ('locked','unlocked','in_progress','completed')),
  progress_pct   int  not null default 0 check (progress_pct between 0 and 100),
  xp_earned      int  not null default 0,
  coins_earned   int  not null default 0,
  time_spent_sec int  not null default 0,
  started_at     timestamptz,
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, plan_id, lesson_key)
);
create index if not exists idx_teach_user_status on public.teaching_progress (user_id, status);
create index if not exists idx_teach_user_plan   on public.teaching_progress (user_id, plan_id);

drop trigger if exists trg_teach_updated on public.teaching_progress;
create trigger trg_teach_updated
  before update on public.teaching_progress
  for each row execute function public.tg_set_updated_at();

-- ---------- 7. ASSESSMENT ----------
create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  plan_id    uuid references public.learning_plans(id) on delete set null,
  concept_id uuid references public.concepts(id) on delete set null,
  status text not null default 'in_progress'
    check (status in ('in_progress','completed','abandoned')),
  score_pct     int,
  correct_count int,
  total_count   int,
  xp_earned     int not null default 0,
  coins_earned  int not null default 0,
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  duration_sec  int,
  data          jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_assess_user           on public.assessment_attempts (user_id);
create index if not exists idx_assess_user_completed on public.assessment_attempts (user_id, completed_at desc);
create index if not exists idx_assess_plan           on public.assessment_attempts (plan_id);

drop trigger if exists trg_assess_updated on public.assessment_attempts;
create trigger trg_assess_updated
  before update on public.assessment_attempts
  for each row execute function public.tg_set_updated_at();

create table if not exists public.assessment_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.assessment_attempts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  question_id text not null,
  concept_id  uuid references public.concepts(id) on delete set null,
  bloom text,
  response jsonb,
  correct_answer jsonb,
  is_correct boolean not null,
  time_spent_sec int not null default 0,
  created_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index if not exists idx_assess_ans_attempt on public.assessment_answers (attempt_id);
create index if not exists idx_assess_ans_user    on public.assessment_answers (user_id);

-- ---------- 8. STUDENT PROGRESS + LEARNING HISTORY ----------
create table if not exists public.student_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  concept_id uuid references public.concepts(id) on delete cascade,
  concept_key text,
  mastery_pct    int not null default 0 check (mastery_pct between 0 and 100),
  diagnostic_pct int,
  assessment_pct int,
  attempts int not null default 0,
  last_activity_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, concept_key)
);
create index if not exists idx_progress_user    on public.student_progress (user_id);
create index if not exists idx_progress_concept on public.student_progress (concept_id);

drop trigger if exists trg_progress_updated on public.student_progress;
create trigger trg_progress_updated
  before update on public.student_progress
  for each row execute function public.tg_set_updated_at();

create table if not exists public.learning_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'diagnostic_started','diagnostic_completed',
    'report_generated','plan_generated',
    'lesson_started','lesson_completed',
    'assessment_started','assessment_completed',
    'concept_mastered'
  )),
  concept_id uuid references public.concepts(id) on delete set null,
  ref_id uuid,
  payload jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists idx_history_user_time on public.learning_history (user_id, occurred_at desc);
create index if not exists idx_history_user_type on public.learning_history (user_id, event_type);

-- =============================================================================
-- GRANTS + RLS
-- =============================================================================

-- Content: public read, service_role writes
grant select on public.subjects, public.chapters, public.concepts,
                public.question_bank, public.lectures to anon, authenticated;
grant all    on public.subjects, public.chapters, public.concepts,
                public.question_bank, public.lectures to service_role;

alter table public.subjects       enable row level security;
alter table public.chapters       enable row level security;
alter table public.concepts       enable row level security;
alter table public.question_bank  enable row level security;
alter table public.lectures       enable row level security;

drop policy if exists "content_read_all"    on public.subjects;
create policy "content_read_all" on public.subjects       for select to anon, authenticated using (true);
drop policy if exists "content_read_all"    on public.chapters;
create policy "content_read_all" on public.chapters       for select to anon, authenticated using (true);
drop policy if exists "content_read_all"    on public.concepts;
create policy "content_read_all" on public.concepts       for select to anon, authenticated using (true);
drop policy if exists "content_read_active" on public.question_bank;
create policy "content_read_active" on public.question_bank for select to anon, authenticated using (is_active);
drop policy if exists "content_read_all"    on public.lectures;
create policy "content_read_all" on public.lectures       for select to anon, authenticated using (true);

-- User-owned tables (user_id = auth.uid())
do $$
declare
  t text;
  user_tables text[] := array[
    'student_profiles','parent_profiles',
    'diagnostic_attempts','diagnostic_answers',
    'diagnostic_reports','learning_plans',
    'teaching_progress',
    'assessment_attempts','assessment_answers',
    'student_progress','learning_history'
  ];
begin
  foreach t in array user_tables loop
    execute format('grant select, insert, update, delete on public.%I to authenticated;', t);
    execute format('grant all on public.%I to service_role;', t);
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists "owner_select" on public.%I;', t);
    execute format('create policy "owner_select" on public.%I for select to authenticated using (user_id = auth.uid());', t);
    execute format('drop policy if exists "owner_insert" on public.%I;', t);
    execute format('create policy "owner_insert" on public.%I for insert to authenticated with check (user_id = auth.uid());', t);
    execute format('drop policy if exists "owner_update" on public.%I;', t);
    execute format('create policy "owner_update" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());', t);
    execute format('drop policy if exists "owner_delete" on public.%I;', t);
    execute format('create policy "owner_delete" on public.%I for delete to authenticated using (user_id = auth.uid());', t);
  end loop;
end$$;

-- parent_student_links: parent-managed; either party can read
grant select, insert, update, delete on public.parent_student_links to authenticated;
grant all on public.parent_student_links to service_role;
alter table public.parent_student_links enable row level security;

drop policy if exists "psl_select" on public.parent_student_links;
create policy "psl_select" on public.parent_student_links for select to authenticated
  using (parent_user_id = auth.uid() or student_user_id = auth.uid());
drop policy if exists "psl_insert" on public.parent_student_links;
create policy "psl_insert" on public.parent_student_links for insert to authenticated
  with check (parent_user_id = auth.uid());
drop policy if exists "psl_update" on public.parent_student_links;
create policy "psl_update" on public.parent_student_links for update to authenticated
  using (parent_user_id = auth.uid()) with check (parent_user_id = auth.uid());
drop policy if exists "psl_delete" on public.parent_student_links;
create policy "psl_delete" on public.parent_student_links for delete to authenticated
  using (parent_user_id = auth.uid());
```

## Phase 1 compatibility

Every Phase 1 service continues to work unchanged:

- `studentService`      → `student_profiles`
- `diagnosticService`   → `diagnostic_attempts`, `diagnostic_answers`
- `reportService`       → `diagnostic_reports` (joins `diagnostic_attempts`)
- `learningPlanService` → `learning_plans`

New tables (`parent_profiles`, `parent_student_links`, content hierarchy,
`teaching_progress`, `assessment_attempts`, `assessment_answers`,
`student_progress`, `learning_history`) are available for future phases with
no UI or service changes required in this sprint.
