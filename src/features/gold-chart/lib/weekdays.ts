/**
 * Day-of-week behaviour of D1 bars (agreed 2026-12-11):
 * - Weeks are Monday–Friday by broker date. The broker's short Sunday bars (market opening
 *   Sunday evening on older server clocks) are merged into the next Monday; Saturday bars
 *   are dropped.
 * - Per weekday: direction, range, change, and how often it holds the week's High/Low.
 * - Monday: is its High/Low broken later in the week, does its direction match the week's
 *   (week = last close vs first open).
 * - Friday: does it go against Monday–Thursday, does it close in the top/bottom 20% of the
 *   week's range.
 * - Monday gap: Monday open vs the previous week's last close, and whether Monday trades
 *   back to that close.
 * Pure functions, no React.
 */
import { type Candle } from './candles'

const DAY = 86400
export const WEEKDAYS = [1, 2, 3, 4, 5] as const
export type Weekday = (typeof WEEKDAYS)[number]
export const WEEKDAY_LABEL: Record<Weekday, string> = {
  1: 'จันทร์',
  2: 'อังคาร',
  3: 'พุธ',
  4: 'พฤหัส',
  5: 'ศุกร์',
}

/** Share of the week's range that counts as "near" its High/Low for the Friday close */
export const NEAR_EXTREME = 0.2
/** Gaps at least this many points get their own fill rate */
export const BIG_GAP_POINTS = 500

export type Day = {
  /** Index of the day's own D1 bar in the input (Monday's, not the folded Sunday's) */
  index: number
  /** Broker date 00:00, epoch seconds */
  date: number
  weekday: Weekday
  open: number
  high: number
  low: number
  close: number
}

export type Week = {
  /** Monday of the week, epoch seconds */
  start: number
  /** Present days, Monday first */
  days: Day[]
}

const weekdayOf = (t: number) => new Date(t * 1000).getUTCDay()
const dayStart = (t: number) => t - (((t % DAY) + DAY) % DAY)

/** D1 bars to Monday–Friday days; a Sunday bar is folded into the Monday after it. */
export function toDays(candles: Candle[]): Day[] {
  const days: Day[] = []
  let sunday: Candle | null = null
  for (let index = 0; index < candles.length; index++) {
    const c = candles[index]
    const date = dayStart(c.server)
    const wd = weekdayOf(date)
    if (wd === 0) {
      sunday = c
      continue
    }
    if (wd === 6) continue
    let d: Day = {
      index,
      date,
      weekday: wd as Weekday,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }
    if (sunday && wd === 1 && date - dayStart(sunday.server) === DAY) {
      d = {
        ...d,
        open: sunday.open,
        high: Math.max(d.high, sunday.high),
        low: Math.min(d.low, sunday.low),
      }
    }
    sunday = null
    days.push(d)
  }
  return days
}

export function toWeeks(days: Day[]): Week[] {
  const weeks: Week[] = []
  for (const d of days) {
    const start = d.date - (d.weekday - 1) * DAY
    const last = weeks[weeks.length - 1]
    if (last && last.start === start) last.days.push(d)
    else weeks.push({ start, days: [d] })
  }
  return weeks
}

/** A count with how many it is out of. */
export type Ratio = { hit: number; of: number }
const ratio = (): Ratio => ({ hit: 0, of: 0 })
export const pct = (r: Ratio) => (r.of > 0 ? (r.hit / r.of) * 100 : null)

export type WeekdayRow = {
  weekday: Weekday
  count: number
  green: Ratio
  /** Close < Open (Close = Open counts as neither) */
  red: Ratio
  /** Average High − Low, points */
  avgRange: number | null
  /** Average (High − Low) ÷ Open, % */
  avgRangePct: number | null
  /** Average (Close − Open) ÷ Open, % (signed) */
  avgChangePct: number | null
  /** Holds the week's High / Low (complete weeks only) */
  weekHigh: Ratio
  weekLow: Ratio
}

export type WeekdayStats = {
  weeks: number
  rows: WeekdayRow[]
  monday: {
    highBroken: Ratio
    lowBroken: Ratio
    bothBroken: Ratio
    neitherBroken: Ratio
    sameAsWeek: Ratio
  }
  friday: {
    againstMonThu: Ratio
    closeNearHigh: Ratio
    closeNearLow: Ratio
  }
  gap: {
    count: number
    up: number
    down: number
    /** Average |gap|, points and % of the previous close */
    avgAbs: number | null
    avgAbsPct: number | null
    filled: Ratio
    bigFilled: Ratio
  }
}

const dir = (from: number, to: number) => (to > from ? 1 : to < from ? -1 : 0)

/**
 * Statistics of the weeks starting at or after `from` (broker time). `point` converts
 * prices to points.
 */
export function weekdayStats(
  candles: Candle[],
  point: number,
  from?: number
): WeekdayStats {
  const allWeeks = toWeeks(toDays(candles))
  const rows = new Map<Weekday, WeekdayRow & { sums: number[] }>(
    WEEKDAYS.map((w) => [
      w,
      {
        weekday: w,
        count: 0,
        green: ratio(),
        red: ratio(),
        avgRange: null,
        avgRangePct: null,
        avgChangePct: null,
        weekHigh: ratio(),
        weekLow: ratio(),
        sums: [0, 0, 0],
      },
    ])
  )
  const monday = {
    highBroken: ratio(),
    lowBroken: ratio(),
    bothBroken: ratio(),
    neitherBroken: ratio(),
    sameAsWeek: ratio(),
  }
  const friday = {
    againstMonThu: ratio(),
    closeNearHigh: ratio(),
    closeNearLow: ratio(),
  }
  const gap = {
    count: 0,
    up: 0,
    down: 0,
    sumAbs: 0,
    sumAbsPct: 0,
    filled: ratio(),
    bigFilled: ratio(),
  }
  let weeks = 0

  for (let w = 0; w < allWeeks.length; w++) {
    const week = allWeeks[w]
    if (from !== undefined && week.start < from) continue
    weeks++
    const days = week.days
    const first = days[0]
    const last = days[days.length - 1]
    const hi = Math.max(...days.map((d) => d.high))
    const lo = Math.min(...days.map((d) => d.low))
    const complete = days.length === 5

    for (const d of days) {
      const r = rows.get(d.weekday)!
      r.count++
      r.green.of++
      if (d.close > d.open) r.green.hit++
      r.red.of++
      if (d.close < d.open) r.red.hit++
      r.sums[0] += (d.high - d.low) / point
      r.sums[1] += ((d.high - d.low) / d.open) * 100
      r.sums[2] += ((d.close - d.open) / d.open) * 100
      if (complete) {
        r.weekHigh.of++
        r.weekLow.of++
      }
    }
    if (complete) {
      // Ties go to the earlier day
      rows.get(days.find((d) => d.high === hi)!.weekday)!.weekHigh.hit++
      rows.get(days.find((d) => d.low === lo)!.weekday)!.weekLow.hit++
    }

    const mon = first.weekday === 1 ? first : null
    const rest = days.slice(1)
    if (mon && rest.length) {
      const up = rest.some((d) => d.high > mon.high)
      const down = rest.some((d) => d.low < mon.low)
      for (const r of [
        monday.highBroken,
        monday.lowBroken,
        monday.bothBroken,
        monday.neitherBroken,
      ])
        r.of++
      if (up) monday.highBroken.hit++
      if (down) monday.lowBroken.hit++
      if (up && down) monday.bothBroken.hit++
      if (!up && !down) monday.neitherBroken.hit++
      const md = dir(mon.open, mon.close)
      const wd = dir(mon.open, last.close)
      if (md !== 0 && wd !== 0) {
        monday.sameAsWeek.of++
        if (md === wd) monday.sameAsWeek.hit++
      }
    }

    const fri = last.weekday === 5 ? last : null
    if (fri && mon && days.length >= 2) {
      const before = days[days.length - 2]
      const monThu = dir(mon.open, before.close)
      const f = dir(fri.open, fri.close)
      if (monThu !== 0 && f !== 0) {
        friday.againstMonThu.of++
        if (monThu !== f) friday.againstMonThu.hit++
      }
      if (hi > lo) {
        friday.closeNearHigh.of++
        friday.closeNearLow.of++
        const pos = (fri.close - lo) / (hi - lo)
        if (pos >= 1 - NEAR_EXTREME) friday.closeNearHigh.hit++
        if (pos <= NEAR_EXTREME) friday.closeNearLow.hit++
      }
    }

    const prevWeek = allWeeks[w - 1]
    if (mon && prevWeek && week.start - prevWeek.start === 7 * DAY) {
      const prevClose = prevWeek.days[prevWeek.days.length - 1].close
      const g = mon.open - prevClose
      if (g !== 0) {
        gap.count++
        if (g > 0) gap.up++
        else gap.down++
        gap.sumAbs += Math.abs(g) / point
        gap.sumAbsPct += (Math.abs(g) / prevClose) * 100
        const filled = g > 0 ? mon.low <= prevClose : mon.high >= prevClose
        gap.filled.of++
        if (filled) gap.filled.hit++
        if (Math.abs(g) / point >= BIG_GAP_POINTS) {
          gap.bigFilled.of++
          if (filled) gap.bigFilled.hit++
        }
      }
    }
  }

  return {
    weeks,
    rows: WEEKDAYS.map((w) => {
      const { sums, ...r } = rows.get(w)!
      return {
        ...r,
        avgRange: r.count ? sums[0] / r.count : null,
        avgRangePct: r.count ? sums[1] / r.count : null,
        avgChangePct: r.count ? sums[2] / r.count : null,
      }
    }),
    monday,
    friday,
    gap: {
      count: gap.count,
      up: gap.up,
      down: gap.down,
      avgAbs: gap.count ? gap.sumAbs / gap.count : null,
      avgAbsPct: gap.count ? gap.sumAbsPct / gap.count : null,
      filled: gap.filled,
      bigFilled: gap.bigFilled,
    },
  }
}

/** One week of the history list: its days and the W1 bar built from them. */
export type WeekSummary = {
  start: number
  days: Day[]
  open: number
  high: number
  low: number
  close: number
  /** Weekdays holding the week's High / Low (ties go to the earlier day) */
  highDay: Weekday
  lowDay: Weekday
  /** Monday's High/Low, when the week has a Monday */
  monHigh: number | null
  monLow: number | null
  /** 1 up, -1 down, 0 flat: last close vs first open */
  dir: number
  /** High − Low in points */
  range: number
  /** (Close − Open) ÷ Open, % */
  changePct: number
  /** All five days present */
  complete: boolean
}

/** Weeks starting at or after `from`, oldest first, each with its W1 summary. */
export function weekHistory(
  candles: Candle[],
  point: number,
  from?: number
): WeekSummary[] {
  return toWeeks(toDays(candles))
    .filter((w) => from === undefined || w.start >= from)
    .map(({ start, days }) => {
      const first = days[0]
      const last = days[days.length - 1]
      const high = Math.max(...days.map((d) => d.high))
      const low = Math.min(...days.map((d) => d.low))
      const mon = first.weekday === 1 ? first : null
      return {
        start,
        days,
        open: first.open,
        high,
        low,
        close: last.close,
        highDay: days.find((d) => d.high === high)!.weekday,
        lowDay: days.find((d) => d.low === low)!.weekday,
        monHigh: mon ? mon.high : null,
        monLow: mon ? mon.low : null,
        dir: dir(first.open, last.close),
        range: (high - low) / point,
        changePct: ((last.close - first.open) / first.open) * 100,
        complete: days.length === 5,
      }
    })
}
