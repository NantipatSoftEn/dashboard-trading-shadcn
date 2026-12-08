/**
 * Trading markets and their hours. Each market is open on weekdays between `open` and
 * `close` on its own local clock, so daylight saving time follows the city by itself.
 * Public holidays are not taken into account.
 */
export type Market = {
  id: 'australia' | 'japan' | 'china' | 'european' | 'london' | 'comex' | 'usa'
  name: string
  /** City whose clock the hours follow */
  city: string
  timeZone: string
  /** Opening time, minutes after local midnight */
  open: number
  /** Closing time, minutes after local midnight */
  close: number
  /** Short code shown in the badge */
  code: string
  /** Bar colour */
  color: string
}

const h = (hour: number) => hour * 60

/** Markets in the order they open each day. */
export const MARKETS: Market[] = [
  {
    id: 'australia',
    name: 'Australia',
    city: 'Sydney',
    timeZone: 'Australia/Sydney',
    open: h(9),
    close: h(18),
    code: 'AU',
    color: '#b45f2b',
  },
  {
    id: 'japan',
    name: 'Japan',
    city: 'Tokyo',
    timeZone: 'Asia/Tokyo',
    open: h(9),
    close: h(18),
    code: 'JP',
    color: '#2fa784',
  },
  {
    id: 'china',
    name: 'China',
    city: 'Shanghai',
    timeZone: 'Asia/Shanghai',
    open: h(9),
    close: h(18),
    code: 'CN',
    color: '#a64ca6',
  },
  {
    id: 'european',
    name: 'European',
    city: 'Frankfurt',
    timeZone: 'Europe/Berlin',
    open: h(8),
    close: h(17),
    code: 'EU',
    color: '#9b2335',
  },
  {
    id: 'london',
    name: 'London',
    city: 'London',
    timeZone: 'Europe/London',
    open: h(8),
    close: h(17),
    code: 'GB',
    color: '#e0605e',
  },
  {
    id: 'comex',
    name: 'COMEX',
    city: 'New York',
    timeZone: 'America/New_York',
    open: h(8),
    close: h(16),
    code: 'CX',
    color: '#c99a2e',
  },
  {
    id: 'usa',
    name: 'USA',
    city: 'New York',
    timeZone: 'America/New_York',
    open: h(9),
    close: h(16),
    code: 'US',
    color: '#4f74c4',
  },
]

export const THAI_TZ = 'Asia/Bangkok'
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const partFormats = new Map<string, Intl.DateTimeFormat>()
/** Wall-clock date and time of an instant in a time zone. */
function wallClock(time: Date, timeZone: string) {
  let fmt = partFormats.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    })
    partFormats.set(timeZone, fmt)
  }
  const p: Record<string, number> = {}
  for (const { type, value } of fmt.formatToParts(time)) {
    if (type !== 'literal') p[type] = Number(value)
  }
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    minutes: p.hour * 60 + p.minute,
    /** The wall clock read as if it were UTC, in ms */
    asUtc: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second),
  }
}

/** The instant when the clock in `timeZone` reads this date at `minutes` after midnight. */
function zonedInstant(
  year: number,
  month: number,
  day: number,
  minutes: number,
  timeZone: string
) {
  const wall = Date.UTC(year, month - 1, day) + minutes * MINUTE
  // Two passes settle the UTC offset, also on days the clocks change
  let t = wall
  for (let i = 0; i < 2; i++) {
    const offset = wallClock(new Date(t), timeZone).asUtc - t
    t = wall - offset
  }
  return t
}

export type MarketWindow = { open: Date; close: Date }

/** Open windows of a market that overlap [from, to), weekends left out. */
export function marketWindows(
  market: Market,
  from: Date,
  to: Date
): MarketWindow[] {
  const out: MarketWindow[] = []
  const start = wallClock(new Date(from.getTime() - DAY), market.timeZone)
  const startDay = Date.UTC(start.year, start.month - 1, start.day)
  for (let d = startDay; d <= to.getTime() + DAY; d += DAY) {
    const date = new Date(d)
    const weekday = date.getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    const [y, m, day] = [
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
    ]
    const open = zonedInstant(y, m, day, market.open, market.timeZone)
    const close = zonedInstant(y, m, day, market.close, market.timeZone)
    if (close > from.getTime() && open < to.getTime()) {
      out.push({ open: new Date(open), close: new Date(close) })
    }
  }
  return out
}

/** Is the market open at this instant? */
export function isMarketOpen(market: Market, time: Date) {
  const wall = wallClock(time, market.timeZone)
  const weekday = new Date(
    Date.UTC(wall.year, wall.month - 1, wall.day)
  ).getUTCDay()
  if (weekday === 0 || weekday === 6) return false
  return wall.minutes >= market.open && wall.minutes < market.close
}

export type MarketStatus = {
  market: Market
  open: boolean
  /** The window open now, or else the next one */
  window: MarketWindow
  /** When the market closes (if open) or opens next */
  nextChange: Date
}

export function marketStatus(market: Market, now: Date): MarketStatus {
  const windows = marketWindows(market, now, new Date(now.getTime() + 8 * DAY))
  const window = windows.find((w) => w.close.getTime() > now.getTime())!
  const open = window.open.getTime() <= now.getTime()
  return {
    market,
    open,
    window,
    nextChange: open ? window.close : window.open,
  }
}

/** Minutes after Thai midnight (Thailand is UTC+7 all year). */
export function thaiMinutes(time: Date) {
  return (((time.getTime() / MINUTE + 7 * 60) % 1440) + 1440) % 1440
}

/** The latest Thai-time `hour`:00 at or before `now`. */
export function lastThaiHour(now: Date, hour: number) {
  const sinceMidnight = thaiMinutes(now) * MINUTE
  let t = now.getTime() - sinceMidnight + hour * HOUR
  if (t > now.getTime()) t -= DAY
  return new Date(Math.floor(t / MINUTE) * MINUTE)
}

const thaiHm = new Intl.DateTimeFormat('en-GB', {
  timeZone: THAI_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "15:00–24:00" in Thai time. */
export function formatThaiWindow(w: MarketWindow) {
  const close = thaiHm.format(w.close).replace(/^00:/, '24:')
  return `${thaiHm.format(w.open)}–${close}`
}

/** "2 ชม. 15 นาที" / "45 นาที" / "1 วัน 3 ชม." */
export function formatCountdown(ms: number) {
  const totalMin = Math.max(0, Math.ceil(ms / MINUTE))
  const d = Math.floor(totalMin / 1440)
  const hr = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  if (d > 0) return `${d} วัน ${hr} ชม.`
  if (hr > 0) return `${hr} ชม. ${m} นาที`
  return `${m} นาที`
}
