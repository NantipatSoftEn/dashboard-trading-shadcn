-- Let /gold-chart keep candles in the browser and fetch only new bars.
-- candles_reset_at: set by mt5-sync when it pulled a timeframe from scratch (first run or
-- --candles-full), so older bars may have changed; the website then reloads everything.

alter table trading.price_source
  add column if not exists candles_reset_at timestamptz;

-- Bars opened at or after p_from_server (epoch seconds of the server clock), same shape as
-- trading.candle_series().
create or replace function trading.candle_series_after(
  p_symbol text,
  p_timeframe text,
  p_from_server bigint
)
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
  where c.symbol = p_symbol
    and c.timeframe = p_timeframe
    and c.time_server >= to_timestamp(p_from_server) at time zone 'UTC'
$$;

grant execute on function trading.candle_series_after(text, text, bigint) to authenticated;
