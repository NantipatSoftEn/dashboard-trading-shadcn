/** Economic calendar rows from trading.economic_events (MT5 calendar). */
export type EconomicEvent = {
  value_id: number
  event_id: number
  event_code: string | null
  event_name: string
  country_code: string | null
  currency: string | null
  time_utc: string
  importance: Importance
  event_type: number
  unit: string | null
  multiplier: number
  digits: number | null
  actual: number | null
  forecast: number | null
  previous: number | null
  revised_previous: number | null
  /** MT5's impact of the actual on the currency: 0 n/a, 1 positive, 2 negative */
  impact: number
}

export type CalendarStatus = {
  exported_at: string | null
  synced_at: string | null
}

/** 0 none, 1 low, 2 moderate, 3 high (ENUM_CALENDAR_EVENT_IMPORTANCE) */
export type Importance = 0 | 1 | 2 | 3

/** ENUM_CALENDAR_EVENT_TYPE: 0 event (speech, meeting), 1 indicator, 2 holiday */
export const EVENT_TYPE_INDICATOR = 1
export const EVENT_TYPE_HOLIDAY = 2

export const IMPORTANCE_OPTIONS = [
  { value: 1, label: 'ต่ำ', dot: 'bg-zinc-400' },
  { value: 2, label: 'กลาง', dot: 'bg-amber-500' },
  { value: 3, label: 'สูง', dot: 'bg-red-600' },
] as const

export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'AUD',
  'NZD',
  'CAD',
  'CHF',
  'CNY',
] as const

export const DEFAULT_IMPORTANCE = [2, 3]
export const DEFAULT_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY']

/** Calendar stops counting as fresh after this long without a new MT5 export. */
export const STALE_AFTER_MS = 60 * 60 * 1000

export const THAI_TZ = 'Asia/Bangkok'
const THAI_OFFSET_MS = 7 * 60 * 60 * 1000 // Thailand has no DST
const DAY_MS = 86_400_000

/** "YYYY-MM-DD" of the Thai date `time` falls on. */
export function thaiDateKey(time: Date): string {
  return new Date(time.getTime() + THAI_OFFSET_MS).toISOString().slice(0, 10)
}

/** Monday ("YYYY-MM-DD", Thai date) of the week that contains `time`. */
export function weekStartKey(time: Date): string {
  const local = new Date(time.getTime() + THAI_OFFSET_MS)
  const dow = (local.getUTCDay() + 6) % 7 // Monday = 0
  return new Date(local.getTime() - dow * DAY_MS).toISOString().slice(0, 10)
}

/** UTC range [from, to) of the Monday–Sunday Thai week starting on `weekKey`. */
export function weekRange(weekKey: string): { from: Date; to: Date } {
  const from = new Date(Date.parse(`${weekKey}T00:00:00Z`) - THAI_OFFSET_MS)
  return { from, to: new Date(from.getTime() + 7 * DAY_MS) }
}

export function shiftWeek(weekKey: string, weeks: number): string {
  return new Date(Date.parse(`${weekKey}T00:00:00Z`) + weeks * 7 * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

export function isValidWeekKey(key: string | undefined): key is string {
  return !!key && /^\d{4}-\d{2}-\d{2}$/.test(key) && !isNaN(Date.parse(key))
}

const MULTIPLIER_SUFFIX = ['', 'K', 'M', 'B', 'T']

/** A calendar figure as MT5 shows it, e.g. "227K", "0.3%", "4.50%". */
export function formatValue(
  value: number | null,
  ev: Pick<EconomicEvent, 'digits' | 'multiplier' | 'unit'>
): string {
  if (value === null || value === undefined) return ''
  const digits = Math.min(Math.max(ev.digits ?? 1, 0), 6)
  const num = value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  const suffix = MULTIPLIER_SUFFIX[ev.multiplier] ?? ''
  const unit = ev.unit === 'percent' ? '%' : ''
  return `${num}${suffix}${unit}`
}

/** Tailwind text color for the actual: MT5 says if it was good or bad for the currency. */
export function impactClass(impact: number): string {
  if (impact === 1) return 'text-emerald-600 dark:text-emerald-400'
  if (impact === 2) return 'text-red-600 dark:text-red-400'
  return ''
}

/** Released (time has passed) but MT5 has no actual figure yet. */
export function isAwaitingResult(ev: EconomicEvent, now: Date): boolean {
  return (
    ev.actual === null &&
    ev.event_type === EVENT_TYPE_INDICATOR &&
    Date.parse(ev.time_utc) <= now.getTime()
  )
}

export function matchesFilters(
  ev: EconomicEvent,
  importance: number[],
  currencies: string[]
): boolean {
  // Holidays have no importance in MT5; show them with the currency filter alone.
  const impOk =
    ev.event_type === EVENT_TYPE_HOLIDAY || importance.includes(ev.importance)
  return impOk && !!ev.currency && currencies.includes(ev.currency)
}

export type DayGroup = { key: string; date: Date; events: EconomicEvent[] }

/** Events grouped by Thai date, in time order. */
export function groupByThaiDay(events: EconomicEvent[]): DayGroup[] {
  const sorted = [...events].sort(
    (a, b) =>
      Date.parse(a.time_utc) - Date.parse(b.time_utc) ||
      b.importance - a.importance
  )
  const groups: DayGroup[] = []
  for (const ev of sorted) {
    const key = thaiDateKey(new Date(ev.time_utc))
    let g = groups[groups.length - 1]
    if (!g || g.key !== key) {
      g = { key, date: new Date(`${key}T00:00:00+07:00`), events: [] }
      groups.push(g)
    }
    g.events.push(ev)
  }
  return groups
}

/** "2 ชม. 15 นาที", "45 นาที", "3 วัน 4 ชม." */
export function formatCountdown(ms: number): string {
  if (ms <= 0) return 'ตอนนี้'
  const totalMin = Math.ceil(ms / 60_000)
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  if (days > 0) return `${days} วัน ${hours} ชม.`
  if (hours > 0) return `${hours} ชม. ${mins} นาที`
  if (mins > 0) return `${mins} นาที`
  return 'ไม่ถึงนาที'
}

/** Parse "2,3" / "USD,EUR" from the URL; undefined when absent or empty. */
export function parseList(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined
  const items = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return items
}
