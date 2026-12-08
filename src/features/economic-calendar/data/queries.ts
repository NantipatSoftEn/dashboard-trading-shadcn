import { useQuery } from '@tanstack/react-query'
import { tradingDb } from '@/lib/supabase'
import {
  type CalendarStatus,
  type EconomicEvent,
  type Importance,
} from '../lib/events'

const COLUMNS =
  'value_id, event_id, event_code, event_name, country_code, currency, time_utc, importance, event_type, unit, multiplier, digits, actual, forecast, previous, revised_previous, impact'
const REFRESH_MS = 5 * 60 * 1000

const toNum = (v: unknown) => (v === null || v === undefined ? null : Number(v))

function normalize(row: Record<string, unknown>): EconomicEvent {
  return {
    ...(row as unknown as EconomicEvent),
    value_id: Number(row.value_id),
    event_id: Number(row.event_id),
    importance: Number(row.importance ?? 0) as Importance,
    event_type: Number(row.event_type ?? 0),
    multiplier: Number(row.multiplier ?? 0),
    digits: toNum(row.digits),
    actual: toNum(row.actual),
    forecast: toNum(row.forecast),
    previous: toNum(row.previous),
    revised_previous: toNum(row.revised_previous),
    impact: Number(row.impact ?? 0),
  }
}

async function fetchEvents(from: Date, to: Date): Promise<EconomicEvent[]> {
  const rows: EconomicEvent[] = []
  const size = 1000
  for (let start = 0; ; start += size) {
    const { data, error } = await tradingDb
      .from('economic_events')
      .select(COLUMNS)
      .gte('time_utc', from.toISOString())
      .lt('time_utc', to.toISOString())
      .order('time_utc')
      .order('value_id')
      .range(start, start + size - 1)
    if (error) throw error
    rows.push(...data.map(normalize))
    if (data.length < size) break
  }
  return rows
}

/** All events of one week; filtering by importance/currency happens in the page. */
export function useWeekEvents(from: Date, to: Date) {
  return useQuery({
    queryKey: ['trading', 'economic-events', from, to],
    queryFn: () => fetchEvents(from, to),
    refetchInterval: REFRESH_MS,
  })
}

async function fetchNextHighImpact(
  currencies: string[]
): Promise<EconomicEvent | null> {
  if (!currencies.length) return null
  const { data, error } = await tradingDb
    .from('economic_events')
    .select(COLUMNS)
    .eq('importance', 3)
    .in('currency', currencies)
    .gt('time_utc', new Date().toISOString())
    .order('time_utc')
    .limit(1)
  if (error) throw error
  return data.length ? normalize(data[0]) : null
}

export function useNextHighImpact(currencies: string[]) {
  return useQuery({
    queryKey: ['trading', 'economic-next', [...currencies].sort().join(',')],
    queryFn: () => fetchNextHighImpact(currencies),
    refetchInterval: 60_000,
  })
}

async function fetchStatus(): Promise<CalendarStatus | null> {
  const { data, error } = await tradingDb
    .from('calendar_status')
    .select('exported_at, synced_at')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  return data
}

export function useCalendarStatus() {
  return useQuery({
    queryKey: ['trading', 'calendar-status'],
    queryFn: fetchStatus,
    refetchInterval: REFRESH_MS,
  })
}
