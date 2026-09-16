-- Number Recognition & Counting item progress — same shape and RLS
-- convention as reading_item_progress / writing_item_progress
-- (supabase/backups/pre-chapter3-2026-09-13/schema.sql), one row per
-- (user, item). Written directly by the client under the signed-in
-- user's own RLS session (modules/math/progressService.ts); localStorage
-- (modules/math/progress.ts) is the instant, always-available cache this
-- mirrors, same "cache-first, remote reconciles" pattern as Reading and
-- Writing.

create table if not exists public.math_item_progress (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  item_kind text not null check (item_kind in ('recognize', 'count')),
  completed_at timestamptz default now() not null,
  constraint math_item_progress_pkey primary key (id),
  constraint math_item_progress_user_id_item_id_key unique (user_id, item_id)
);

alter table public.math_item_progress enable row level security;

drop policy if exists "own math progress select" on public.math_item_progress;
create policy "own math progress select" on public.math_item_progress
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "own math progress insert" on public.math_item_progress;
create policy "own math progress insert" on public.math_item_progress
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "own math progress update" on public.math_item_progress;
create policy "own math progress update" on public.math_item_progress
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own math progress delete" on public.math_item_progress;
create policy "own math progress delete" on public.math_item_progress
  for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.math_item_progress to authenticated;
grant all on public.math_item_progress to service_role;
