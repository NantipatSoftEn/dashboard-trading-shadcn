-- Economic news calendar from MT5.
-- An MQL5 Service (mt5-sync/mql5/EconomicCalendarExport.mq5) running in the sync terminal writes the
-- MT5 calendar (7 days back to 14 days ahead) to a JSON file every 5 minutes; sync_mt5.py upserts it
-- here on every run. One row per release (MqlCalendarValue), so the same event appears once a month etc.

create table if not exists trading.economic_events (
  value_id          bigint primary key,           -- MqlCalendarValue.id (one release)
  event_id          bigint not null,              -- MqlCalendarEvent.id (stable per indicator)
  event_code        text,                         -- MqlCalendarEvent.event_code, e.g. "nonfarm-payrolls"
  event_name        text not null,                -- English name
  country_id        integer,                      -- MqlCalendarCountry.id
  country_code      text,                         -- ISO 3166-1 alpha-2 ("US", "EU" for the euro area)
  currency          text,                         -- "USD", "EUR", ...
  time_utc          timestamptz not null,         -- release time in UTC
  period            date,                         -- period the figure is for
  importance        smallint not null default 0,  -- 0 none, 1 low, 2 moderate, 3 high
  event_type        smallint not null default 0,  -- 0 event, 1 indicator, 2 holiday
  sector            smallint,                     -- ENUM_CALENDAR_EVENT_SECTOR
  frequency         smallint,                     -- ENUM_CALENDAR_EVENT_FREQUENCY
  unit              text,                         -- ENUM_CALENDAR_EVENT_UNIT without prefix: none, percent, currency, job, ...
  multiplier        smallint not null default 0,  -- 0 none, 1 thousands, 2 millions, 3 billions, 4 trillions
  digits            smallint,                     -- decimals MT5 shows for this event
  actual            numeric,                      -- null until released
  forecast          numeric,
  previous          numeric,
  revised_previous  numeric,
  impact            smallint not null default 0,  -- MT5 impact of the actual on the currency: 0 n/a, 1 positive, 2 negative
  source_url        text,
  updated_at        timestamptz not null default now()
);

create index if not exists economic_events_time_idx on trading.economic_events (time_utc);
create index if not exists economic_events_event_idx on trading.economic_events (event_id, time_utc);

-- When the calendar was last exported by MT5 and pushed by mt5-sync (one row).
create table if not exists trading.calendar_status (
  id              smallint primary key default 1 check (id = 1),
  exported_at     timestamptz,                    -- when the MT5 Service wrote the file
  synced_at       timestamptz,                    -- when mt5-sync pushed it
  range_from      timestamptz,
  range_to        timestamptz,
  event_count     integer
);

alter table trading.economic_events enable row level security;
alter table trading.calendar_status enable row level security;

create policy "viewers read economic events" on trading.economic_events
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert economic events" on trading.economic_events
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update economic events" on trading.economic_events
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

create policy "viewers read calendar status" on trading.calendar_status
  for select to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers insert calendar status" on trading.calendar_status
  for insert to authenticated
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));
create policy "viewers update calendar status" on trading.calendar_status
  for update to authenticated
  using (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())))
  with check (exists (select 1 from trading.viewers v where v.user_id = (select auth.uid())));

grant select, insert, update on trading.economic_events, trading.calendar_status to authenticated;
grant all on trading.economic_events, trading.calendar_status to service_role;
