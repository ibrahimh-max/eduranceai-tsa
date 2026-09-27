-- Persist the conceptual learner placement selected during conversational
-- onboarding without overloading the legacy numeric Grade 6-10 field.
--
-- Existing rows remain valid with learning_stage/learning_level NULL and keep
-- their current non-null grade/board values. RLS is intentionally unchanged:
-- ownership continues to be enforced by student_profiles.user_id.

alter table public.student_profiles
  add column if not exists learning_stage text,
  add column if not exists learning_level text,
  alter column grade drop not null,
  alter column board drop not null;

comment on column public.student_profiles.learning_stage is
  'Conceptual learner stage: starting_out, building_basics, growing_skills, or high_school.';
comment on column public.student_profiles.learning_level is
  'Explicit learner level from pre_k through grade_10; does not replace legacy grade.';

alter table public.student_profiles
  add constraint student_profiles_learning_stage_check
    check (
      learning_stage is null
      or learning_stage in ('starting_out', 'building_basics', 'growing_skills', 'high_school')
    ) not valid,
  add constraint student_profiles_learning_level_check
    check (
      learning_level is null
      or learning_level in (
        'pre_k', 'kg',
        'grade_1', 'grade_2', 'grade_3', 'grade_4', 'grade_5',
        'grade_6', 'grade_7', 'grade_8', 'grade_9', 'grade_10'
      )
    ) not valid,
  add constraint student_profiles_learning_placement_check
    check (
      -- Legacy profiles: both new fields are absent and the original
      -- grade/board contract remains intact.
      (
        learning_stage is null
        and learning_level is null
        and grade is not null
        and board is not null
      )
      or
      -- Starting Out and Building Basics never receive fabricated numeric
      -- grades or curriculum boards.
      (
        learning_stage = 'starting_out'
        and learning_level in ('pre_k', 'kg')
        and grade is null
        and board is null
      )
      or
      (
        learning_stage = 'building_basics'
        and learning_level in ('grade_1', 'grade_2', 'grade_3', 'grade_4', 'grade_5')
        and grade is null
        and board is null
      )
      or
      -- Existing diagnostic/runtime consumers retain the matching numeric
      -- grade and only currently supported diagnostic boards.
      (
        learning_stage = 'growing_skills'
        and learning_level in ('grade_6', 'grade_7', 'grade_8')
        and grade in (6, 7, 8)
        and learning_level = 'grade_' || grade::text
        and board in ('CBSE', 'State')
      )
      or
      (
        learning_stage = 'high_school'
        and learning_level in ('grade_9', 'grade_10')
        and grade in (9, 10)
        and learning_level = 'grade_' || grade::text
        and board in ('CBSE', 'State')
      )
    ) not valid;

alter table public.student_profiles
  validate constraint student_profiles_learning_stage_check,
  validate constraint student_profiles_learning_level_check,
  validate constraint student_profiles_learning_placement_check;

-- Reversal is intentionally not automated: after lower-level rows exist,
-- grade/board cannot safely be made NOT NULL again without first migrating or
-- removing those rows. A reviewed rollback can drop the three constraints and
-- two columns, then restore NOT NULL only after confirming no NULL values.
