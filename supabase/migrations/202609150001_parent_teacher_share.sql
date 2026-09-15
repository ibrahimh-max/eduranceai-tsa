-- Parent-Teacher Update System — last-shared-at marker.
--
-- This is the ONE new piece of persisted state this feature introduces;
-- everything else in the "what's changed since last share" view (resolved
-- confusions, mastery-band movement) is a derived read from data that
-- already exists (see modules/parent/teacherUpdate.ts).
--
-- Same shape and RLS convention as the existing pulse_schedule table: one
-- row per user, written directly by the client (never blocking the UI —
-- see modules/parent/shareTracking.ts's localStorage-first pattern, of
-- which this table is only a best-effort remote mirror).

create table if not exists public.parent_teacher_share (
  user_id uuid not null,
  last_shared_at timestamptz not null,
  updated_at timestamptz not null default now(),
  constraint parent_teacher_share_pkey primary key (user_id),
  constraint parent_teacher_share_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete cascade
);

alter table public.parent_teacher_share enable row level security;

drop policy if exists "Users manage their own teacher share marker" on public.parent_teacher_share;
create policy "Users manage their own teacher share marker" on public.parent_teacher_share
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Parent-only surface (never reached logged out), so unlike some of the
-- app's other best-effort-write tables this one does not grant anon.
grant select, insert, update, delete on public.parent_teacher_share to authenticated;
grant all on public.parent_teacher_share to service_role;
