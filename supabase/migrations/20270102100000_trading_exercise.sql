-- Walk / run log for the /exercise page.
-- Private: every row and photo belongs to one login and only that login can see it.
-- Writing also needs a row in trading.viewers, like the rest of this site.

create table if not exists trading.exercise_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day           date not null,  -- Thai calendar day
  kind          text not null check (kind in ('walk', 'run')),
  distance_km   numeric(6, 2) not null check (distance_km > 0),
  duration_sec  integer not null check (duration_sec > 0),
  photo_path    text,  -- object in the exercise-photos bucket: <user_id>/<uuid>.jpg
  created_at    timestamptz not null default now()
);

create index if not exists exercise_sessions_user_day_idx
  on trading.exercise_sessions (user_id, day);

create table if not exists trading.exercise_settings (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  weekly_goal_km  numeric(6, 2) not null check (weekly_goal_km > 0),
  updated_at      timestamptz not null default now()
);

alter table trading.exercise_sessions enable row level security;
alter table trading.exercise_settings enable row level security;

create policy "owner manages exercise sessions" on trading.exercise_sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from trading.viewers v where v.user_id = (select auth.uid()))
  );

create policy "owner manages exercise settings" on trading.exercise_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from trading.viewers v where v.user_id = (select auth.uid()))
  );

grant select, insert, update, delete on trading.exercise_sessions to authenticated;
grant select, insert, update, delete on trading.exercise_settings to authenticated;
grant all on trading.exercise_sessions, trading.exercise_settings to service_role;

-- Photos: private bucket, each login only reaches the folder named after its own id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-photos', 'exercise-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "exercise-photos owner select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "exercise-photos owner insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from trading.viewers v where v.user_id = (select auth.uid()))
  );
create policy "exercise-photos owner delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'exercise-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
