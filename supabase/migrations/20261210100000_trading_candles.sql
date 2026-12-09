-- Gold price chart (/gold-chart): OHLC candles pulled from MT5 by mt5-sync.
-- Candles come from one "price source" account chosen on the website (trading.price_source).
-- Every timeframe is pulled as MT5 builds it (never aggregated here), so D1/W1/MN1 follow the
-- broker's day, which starts at 00:00 server time.

create table if not exists trading.candles (
  symbol       text not null,                -- broker symbol name, e.g. XAUUSD, XAUUSDm, GOLD
  timeframe    text not null check (timeframe in ('M15', 'H1', 'H4', 'D1', 'W1', 'MN1')),
  time_server  timestamp not null,           -- bar open time on the broker clock (as MT5 shows it)
  time_utc     timestamptz not null,         -- the same instant in UTC
  open         numeric not null,
  high         numeric not null,
  low          numeric not null,
  close        numeric not null,
  tick_volume  bigint not null default 0,
  spread       integer not null default 0,   -- in points
  real_volume  bigint not null default 0,
  synced_at    timestamptz not null default now(),
  primary key (symbol, timeframe, time_server)
);

-- Which account and symbol mt5-sync pulls candles from (one row).
create table if not exists trading.price_source (
  id              smallint primary key default 1 check (id = 1),
  account_login   bigint references trading.accounts (login) on delete set null,
  symbol          text,                      -- null = mt5-sync finds the gold symbol by itself
  -- filled in by mt5-sync
  resolved_symbol text,                      -- the symbol actually used
  digits          smallint,                  -- price decimals of the symbol
  point           numeric,                   -- size of one point, e.g. 0.01
  synced_at       timestamptz,
  sync_error      text,
  updated_at      timestamptz not null default now()
);

alter table trading.candles enable row level security;
alter table trading.price_source enable row level security;

create policy "viewers read candles" on trading.candles
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert candles" on trading.candles
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update candles" on trading.candles
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

create policy "viewers read price source" on trading.price_source
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert price source" on trading.price_source
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update price source" on trading.price_source
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

grant select, insert, update on trading.candles, trading.price_source to authenticated;
grant all on trading.candles, trading.price_source to service_role;

-- All candles of one symbol and timeframe in a single compact JSON array, oldest first:
-- [time_utc (epoch s), time_server (epoch s, server clock read as UTC), open, high, low, close,
--  tick_volume, spread]. One call instead of paging 1,000 rows at a time.
create or replace function trading.candle_series(p_symbol text, p_timeframe text)
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    json_agg(
      json_build_array(
        extract(epoch from c.time_utc)::bigint,
        extract(epoch from c.time_server)::bigint,
        c.open, c.high, c.low, c.close, c.tick_volume, c.spread
      )
      order by c.time_server
    ),
    '[]'::json
  )
  from trading.candles c
  where c.symbol = p_symbol and c.timeframe = p_timeframe
$$;

grant execute on function trading.candle_series(text, text) to authenticated;
