-- Price digits per symbol (from MT5 symbol_info) so the dashboard can show prices like the terminal.
alter table trading.deals add column if not exists digits smallint;

create or replace view trading.positions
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
    count(*) as deal_count,
    max(digits) as digits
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
  a.deal_count,
  a.digits
from agg a
join first_in f using (account_login, position_id);
