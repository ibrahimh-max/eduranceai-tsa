# Phase 3D — Learning MRI persistence

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

```sql
create table if not exists public.learning_mri_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mri jsonb not null,
  subject_names jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists learning_mri_reports_user_generated_idx
  on public.learning_mri_reports (user_id, generated_at desc);

-- Data API grants
grant select, insert, update, delete on public.learning_mri_reports to authenticated;
grant all on public.learning_mri_reports to service_role;

-- RLS
alter table public.learning_mri_reports enable row level security;

drop policy if exists "own mri select" on public.learning_mri_reports;
create policy "own mri select" on public.learning_mri_reports
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "own mri insert" on public.learning_mri_reports;
create policy "own mri insert" on public.learning_mri_reports
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "own mri update" on public.learning_mri_reports;
create policy "own mri update" on public.learning_mri_reports
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own mri delete" on public.learning_mri_reports;
create policy "own mri delete" on public.learning_mri_reports
  for delete to authenticated using (auth.uid() = user_id);
```

Notes:
- Source of truth is Supabase. Client-side `localStorage` is only a cache
  used for instant first render.
- If the table has not been created yet, remote reads/writes fail silently
  and the app continues to work using the local cache.
