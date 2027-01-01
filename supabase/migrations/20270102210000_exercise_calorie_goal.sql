-- The exercise goal is now a calorie total with no deadline. When it is reached the
-- person sets the next goal, which counts from zero, and the finished one is kept.
-- Calories are calculated in the app from body weight, distance and time.

-- weekly_goal_km is no longer used; it stays, without NOT NULL, so nothing saved is lost.
alter table trading.exercise_settings
  alter column weekly_goal_km drop not null,
  add column if not exists weight_kg numeric(5, 1) check (weight_kg between 20 and 300);

-- The goal with the latest started_at is the current one. A round counts toward the
-- goal that was current when the round was recorded (exercise_sessions.created_at).
create table if not exists trading.exercise_goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_kcal    integer not null check (goal_kcal > 0),
  started_at   timestamptz not null default now(),  -- '-infinity' on the first goal: counts every round
  -- Filled in when the next goal starts, so later weight changes don't rewrite history
  final_kcal   integer check (final_kcal >= 0),
  reached_day  date,  -- Thai calendar day of the round that reached the goal
  unique (user_id, started_at)
);

alter table trading.exercise_goals enable row level security;

create policy "owner manages exercise goals" on trading.exercise_goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from trading.viewers v where v.user_id = (select auth.uid()))
  );

grant select, insert, update, delete on trading.exercise_goals to authenticated;
grant all on trading.exercise_goals to service_role;
