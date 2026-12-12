/**
 * All D1 bars of one weekday side by side (agreed 2026-12-12), for /gold-stats "แท่งตามวัน":
 * - Days come from toDays(): Monday–Friday by broker date, a Sunday stub folded into the
 *   Monday after it (Sunday's open, combined High/Low, Monday's close).
 * - Three ways to draw them:
 *   chain = each bar opens where the one before closed (starting at 100), keeping its own
 *           body and wicks as a % of its open, so the line shows "only this weekday";
 *   real  = actual prices (gaps between bars);
 *   zero  = every bar starts at 0, axis in % from its own open.
 * - Patterns use the real previous trading day, as on the main chart.
 * Pure functions, no React.
 */
import { type Candle, candlePatterns, type Pattern } from './candles'
import { type StatsScope, toDays, type Weekday } from './weekdays'

export const DAY_CANDLE_MODES = ['chain', 'real', 'zero'] as const
export type DayCandleMode = (typeof DAY_CANDLE_MODES)[number]

export const DAY_CANDLE_MODE_LABEL: Record<DayCandleMode, string> = {
  chain: 'ต่อแท่ง (%)',
  real: 'ราคาจริง',
  zero: 'เริ่มที่ 0 (%)',
}

/** Value the chained series starts at */
export const CHAIN_BASE = 100

export type DayCandle = {
  /** Index of the day's own D1 bar in the input */
  index: number
  /** Broker date 00:00, epoch seconds */
  date: number
  /** Actual prices (Sunday folded in) */
  open: number
  high: number
  low: number
  close: number
  /** Drawn values for the chosen mode */
  draw: { open: number; high: number; low: number; close: number }
  /** (Close − Open) ÷ Open, % */
  changePct: number
  /** High − Low, points */
  rangePts: number
  patterns: Pattern[]
}

type Ohlc = { open: number; high: number; low: number; close: number }

const asCandle = (d: Ohlc): Candle => ({
  utc: 0,
  server: 0,
  volume: 0,
  spread: 0,
  open: d.open,
  high: d.high,
  low: d.low,
  close: d.close,
})

/** D1 bars of one weekday, in time order, drawn the chosen way. */
export function dayCandles(
  candles: Candle[],
  weekday: Weekday,
  mode: DayCandleMode,
  point: number,
  scope: StatsScope = {}
): DayCandle[] {
  const days = toDays(candles)
  const out: DayCandle[] = []
  let level = CHAIN_BASE
  for (let k = 0; k < days.length; k++) {
    const d = days[k]
    if (d.weekday !== weekday) continue
    if (scope.from !== undefined && d.date < scope.from) continue
    if (scope.to !== undefined && d.date > scope.to) continue
    if (scope.keep && !scope.keep(d.index)) continue
    if (!(d.open > 0)) continue
    const rel = (v: number) => v / d.open
    let draw: Ohlc
    if (mode === 'real') {
      draw = { open: d.open, high: d.high, low: d.low, close: d.close }
    } else if (mode === 'zero') {
      const p = (v: number) => (rel(v) - 1) * 100
      draw = { open: 0, high: p(d.high), low: p(d.low), close: p(d.close) }
    } else {
      draw = {
        open: level,
        high: level * rel(d.high),
        low: level * rel(d.low),
        close: level * rel(d.close),
      }
      level = draw.close
    }
    const prev = days[k - 1]
    out.push({
      index: d.index,
      date: d.date,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
      draw,
      changePct: (rel(d.close) - 1) * 100,
      rangePts: (d.high - d.low) / point,
      patterns: candlePatterns(asCandle(d), prev ? asCandle(prev) : undefined),
    })
  }
  return out
}

/** Pattern groups counted in the summary strip (bull + bear together) */
export const SUMMARY_PATTERNS: { label: string; of: Pattern[] }[] = [
  { label: 'Doji', of: ['doji'] },
  { label: 'Pin', of: ['bullPin', 'bearPin'] },
  { label: 'Engulfing', of: ['bullEngulf', 'bearEngulf'] },
  { label: 'Inside', of: ['inside'] },
  { label: 'Outside', of: ['outside'] },
]

export type DayCandleSummary = {
  count: number
  green: number
  red: number
  /** Average (High − Low) ÷ Open, % */
  avgRangePct: number | null
  /** Average High − Low, points */
  avgRangePts: number | null
  /** Share of bars per SUMMARY_PATTERNS entry, % */
  patterns: { label: string; pct: number | null }[]
  /** All bars chained: product of Close ÷ Open − 1, % */
  cumulativePct: number | null
}

export function summarizeDayCandles(bars: DayCandle[]): DayCandleSummary {
  const n = bars.length
  let green = 0
  let red = 0
  let rangePct = 0
  let rangePts = 0
  let growth = 1
  for (const b of bars) {
    if (b.close > b.open) green++
    else if (b.close < b.open) red++
    rangePct += ((b.high - b.low) / b.open) * 100
    rangePts += b.rangePts
    growth *= b.close / b.open
  }
  return {
    count: n,
    green,
    red,
    avgRangePct: n ? rangePct / n : null,
    avgRangePts: n ? rangePts / n : null,
    patterns: SUMMARY_PATTERNS.map((p) => ({
      label: p.label,
      pct: n
        ? (bars.filter((b) => b.patterns.some((x) => p.of.includes(x))).length /
            n) *
          100
        : null,
    })),
    cumulativePct: n ? (growth - 1) * 100 : null,
  }
}
