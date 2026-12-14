-- Lines drawn on /gold-chart (horizontal line, trendline, Fibonacci retracement).
-- One set per symbol, shown on every timeframe. Points are anchored by UTC time and price,
-- so a line drawn on D1 lands on the same prices on H1.

create table if not exists trading.drawings (
  id            uuid primary key default gen_random_uuid(),
  symbol        text not null,
  kind          text not null check (kind in ('hline', 'trend', 'fib')),
  -- [{"t": epoch seconds UTC, "p": price}, ...]: 1 point for hline, 2 for trend and fib
  points        jsonb not null,
  color         text not null default 'other',  -- mn | w1 | d1 | h4 | other
  extend_right  boolean not null default false,  -- trendline only
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists drawings_symbol_idx on trading.drawings (symbol);

alter table trading.drawings enable row level security;

create policy "viewers read drawings" on trading.drawings
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert drawings" on trading.drawings
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update drawings" on trading.drawings
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers delete drawings" on trading.drawings
  for delete to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

grant select, insert, update, delete on trading.drawings to authenticated;
grant all on trading.drawings to service_role;
