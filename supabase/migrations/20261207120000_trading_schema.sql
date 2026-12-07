-- Trading dashboard: MT5 history synced from the PC by mt5-sync/sync_mt5.py
-- Lives in its own schema so it stays apart from the other tables in this project.
-- After running this, add "trading" to Exposed schemas in the project's Data API settings.

create schema if not exists trading;

-- People allowed to read (and sync) trading data. Add your own auth user id here.
create table trading.viewers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

create table trading.accounts (
  login bigint primary key,
  server text not null,
  name text,
  company text,
  currency text,
  leverage integer,
  trade_mode smallint,            -- 0 demo, 1 contest, 2 real
  balance numeric,
  equity numeric,
  broker_tz text,                 -- rule used to turn broker server time into UTC
  last_synced_at timestamptz,
  updated_at timestamptz not null default now()
);

-- One row per MT5 deal (a fill). Trades/positions are built from these in the view below.
create table trading.deals (
  account_login bigint not null references trading.accounts (login) on delete cascade,
  ticket bigint not null,
  order_ticket bigint,
  position_id bigint,
  time_server timestamp not null, -- raw broker server time, kept for re-conversion
  time_utc timestamptz not null,
  type smallint not null,         -- DEAL_TYPE_*: 0 buy, 1 sell, 2 balance, ...
  entry smallint not null,        -- DEAL_ENTRY_*: 0 in, 1 out, 2 inout, 3 out_by
  reason smallint,
  magic bigint,
  symbol text,
  volume numeric not null default 0,
  price numeric,
  sl numeric,                     -- SL/TP of the order behind this deal (0 = none)
  tp numeric,
  commission numeric not null default 0,
  swap numeric not null default 0,
  profit numeric not null default 0,
  fee numeric not null default 0,
  comment text,
  external_id text,
  synced_at timestamptz not null default now(),
  primary key (account_login, ticket)
);

create index deals_position_idx on trading.deals (account_login, position_id);
create index deals_time_idx on trading.deals (account_login, time_utc desc);

-- Positions (one row per trade), built from buy/sell deals.
create view trading.positions
with (security_invoker = true) as
with d as (
  select *
  from trading.deals
  where type in (0, 1) and coalesce(position_id, 0) <> 0
),
agg as (
  select
    account_login,
    position_id,
    max(symbol) as symbol,
    min(time_utc) filter (where entry = 0) as open_time,
    max(time_utc) filter (where entry in (1, 3)) as close_time,
    sum(volume) filter (where entry = 0) as volume_in,
    sum(volume) filter (where entry in (1, 3)) as volume_out,
    sum(price * volume) filter (where entry = 0)
      / nullif(sum(volume) filter (where entry = 0), 0) as open_price,
    sum(price * volume) filter (where entry in (1, 3))
      / nullif(sum(volume) filter (where entry in (1, 3)), 0) as close_price,
    sum(profit) as profit,
    sum(commission) as commission,
    sum(swap) as swap,
    sum(fee) as fee,
    count(*) as deal_count
  from d
  group by account_login, position_id
),
first_in as (
  select distinct on (account_login, position_id)
    account_login, position_id, type as in_type,
    nullif(sl, 0) as sl, nullif(tp, 0) as tp, magic, comment
  from d
  where entry = 0
  order by account_login, position_id, time_utc, ticket
)
select
  a.account_login,
  a.position_id,
  a.symbol,
  case f.in_type when 0 then 'buy' else 'sell' end as side,
  a.open_time,
  a.close_time,
  a.volume_in as volume,
  a.open_price,
  a.close_price,
  f.sl,
  f.tp,
  a.profit,
  a.commission,
  a.swap,
  a.fee,
  a.profit + a.commission + a.swap + a.fee as net_profit,
  case
    when coalesce(a.volume_out, 0) >= a.volume_in then 'closed'
    when coalesce(a.volume_out, 0) > 0 then 'partial'
    else 'open'
  end as status,
  -- planned reward:risk from the SL/TP set when the order was sent
  case
    when f.sl is not null and f.tp is not null and a.open_price <> f.sl
      then abs(f.tp - a.open_price) / abs(a.open_price - f.sl)
  end as planned_rr,
  -- realized R: price move divided by the SL distance (before costs)
  case
    when f.sl is not null and a.close_price is not null and a.open_price <> f.sl
      then (case when f.in_type = 0 then a.close_price - a.open_price
                 else a.open_price - a.close_price end)
           / abs(a.open_price - f.sl)
  end as r_multiple,
  f.magic,
  f.comment,
  a.deal_count
from agg a
join first_in f using (account_login, position_id);

-- Row Level Security: only people listed in trading.viewers can see or write anything.
alter table trading.viewers enable row level security;
alter table trading.accounts enable row level security;
alter table trading.deals enable row level security;

create policy "viewer reads own row" on trading.viewers
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "viewers read accounts" on trading.accounts
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert accounts" on trading.accounts
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update accounts" on trading.accounts
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

create policy "viewers read deals" on trading.deals
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert deals" on trading.deals
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update deals" on trading.deals
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

-- Grants: signed-in users only (anon gets nothing); RLS above narrows it to viewers.
revoke all on schema trading from public, anon;
grant usage on schema trading to authenticated, service_role;
revoke all on all tables in schema trading from public, anon;
grant select on trading.viewers to authenticated;
grant select, insert, update on trading.accounts, trading.deals to authenticated;
grant select on trading.positions to authenticated;
grant all on all tables in schema trading to service_role;
