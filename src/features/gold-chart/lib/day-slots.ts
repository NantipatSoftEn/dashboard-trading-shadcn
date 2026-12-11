/**
 * H4 bars inside the broker day (agreed 2026-12-11): a day is 00:00–24:00 broker time
 * with six H4 slots (00, 04, 08, 12, 16, 20). Saturday/Sunday days are dropped (the
 * market is Monday–Friday; the broker's short Sunday-evening bars are left out here).
 * Per slot: direction, range, change, and how often it holds the day's High/Low; plus
 * one D1 bar per day built from its H4 bars for the history cards. Pure functions.
 */
import { type Candle } from './candles'
import { type Group, type SlotBar, summarizeGroup } from './groups'
import { inScope, type Ratio, type StatsScope } from './weekdays'

const DAY = 86400
export const H4_SLOTS = 6

const dayStart = (t: number) => t - (((t % DAY) + DAY) % DAY)

/** H4 bars to Monday–Friday days, oldest first. */
export function toDayGroups(candles: Candle[]) {
  const days: { start: number; bars: SlotBar[] }[] = []
  for (let index = 0; index < candles.length; index++) {
    const c = candles[index]
    const start = dayStart(c.server)
    const wd = new Date(start * 1000).getUTCDay()
    if (wd === 0 || wd === 6) continue
    const bar: SlotBar = {
      index,
      slot: Math.floor((c.server - start) / (4 * 3600)),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }
    const last = days[days.length - 1]
    if (last && last.start === start) last.bars.push(bar)
    else days.push({ start, bars: [bar] })
  }
  return days
}

/** Days inside `scope` (kept by their first bar), oldest first, each summed up into a D1 bar. */
export function dayHistory(
  candles: Candle[],
  point: number,
  scope: StatsScope = {}
): Group[] {
  const keep = scope.keep ?? (() => true)
  return toDayGroups(candles)
    .filter((d) => inScope(d.start, scope) && keep(d.bars[0].index))
    .map((d) => summarizeGroup(d.start, d.bars, H4_SLOTS, point))
}

export type SlotRow = {
  slot: number
  count: number
  green: Ratio
  red: Ratio
  /** Average High − Low, points */
  avgRange: number | null
  /** Average (High − Low) ÷ Open, % */
  avgRangePct: number | null
  /** Average (Close − Open) ÷ Open, % (signed) */
  avgChangePct: number | null
  /** Holds the day's High / Low (complete days only) */
  dayHigh: Ratio
  dayLow: Ratio
}

/**
 * Per-slot statistics of the days inside `scope`. A slot row counts only the bars
 * `scope.keep` keeps; `days` counts the days whose first bar it keeps.
 */
export function slotStats(
  candles: Candle[],
  point: number,
  scope: StatsScope = {}
): { days: number; rows: SlotRow[] } {
  const keep = scope.keep ?? (() => true)
  const days = toDayGroups(candles)
    .filter((d) => inScope(d.start, scope))
    .map((d) => summarizeGroup(d.start, d.bars, H4_SLOTS, point))
  const rows = Array.from({ length: H4_SLOTS }, (_, slot) => ({
    slot,
    count: 0,
    green: { hit: 0, of: 0 },
    red: { hit: 0, of: 0 },
    dayHigh: { hit: 0, of: 0 },
    dayLow: { hit: 0, of: 0 },
    sums: [0, 0, 0],
  }))
  for (const d of days) {
    for (const b of d.bars) {
      const r = rows[b.slot]
      if (!r || !keep(b.index)) continue
      r.count++
      r.green.of++
      r.red.of++
      if (b.close > b.open) r.green.hit++
      if (b.close < b.open) r.red.hit++
      r.sums[0] += (b.high - b.low) / point
      r.sums[1] += ((b.high - b.low) / b.open) * 100
      r.sums[2] += ((b.close - b.open) / b.open) * 100
      if (d.complete) {
        r.dayHigh.of++
        r.dayLow.of++
      }
    }
    if (d.complete) {
      const at = (slot: number) => d.bars.find((b) => b.slot === slot)!
      if (keep(at(d.highSlot).index)) rows[d.highSlot].dayHigh.hit++
      if (keep(at(d.lowSlot).index)) rows[d.lowSlot].dayLow.hit++
    }
  }
  return {
    days: days.filter((d) => keep(d.bars[0].index)).length,
    rows: rows.map(({ sums, ...r }) => ({
      ...r,
      avgRange: r.count ? sums[0] / r.count : null,
      avgRangePct: r.count ? sums[1] / r.count : null,
      avgChangePct: r.count ? sums[2] / r.count : null,
    })),
  }
}

/** Hours to add to broker time for Thai time (UTC+7), from a bar's utc/server pair. */
export function thaiOffsetHours(c: Candle) {
  return 7 - Math.round((c.server - c.utc) / 3600)
}
