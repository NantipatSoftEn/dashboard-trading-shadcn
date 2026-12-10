/**
 * VWAP with standard deviation bands for /gold-chart. Pure functions, no React.
 *
 * Volume = MT5 tick volume (gold has no real volume). Price = (H + L + C) / 3.
 * The sums restart at each new day, week (Monday) or month of the broker's
 * calendar, as TradingView's session VWAP does. The bands are the
 * volume-weighted standard deviation of the price around the VWAP.
 */
import { type Candle, isIntraday, type Timeframe } from './candles'

export const VWAP_PERIODS = ['day', 'week', 'month'] as const
export type VwapPeriod = (typeof VWAP_PERIODS)[number]

export const VWAP_PERIOD_LABEL: Record<VwapPeriod, string> = {
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
}

export const VWAP_BANDS = [1, 2, 3] as const
export type VwapBand = (typeof VWAP_BANDS)[number]

export type VwapSettings = {
  show: boolean
  period: VwapPeriod
  /** Which ±k×SD bands are drawn */
  bands: VwapBand[]
}

export const DEFAULT_VWAP_SETTINGS: VwapSettings = {
  show: false,
  period: 'day',
  bands: [1, 2],
}

/** VWAP and its SD of one bar, plus where its period starts. */
export type VwapPoint = {
  vwap: number
  sd: number
  /** Index of the first bar of this bar's period */
  start: number
}

/**
 * A daily VWAP is one bar long on D1 and above, so it is not offered there;
 * a weekly one is not offered on W1/MN1 and a monthly one not on MN1.
 */
export function vwapPeriodsFor(tf: Timeframe): VwapPeriod[] {
  if (isIntraday(tf)) return [...VWAP_PERIODS]
  if (tf === 'D1') return ['week', 'month']
  if (tf === 'W1') return ['month']
  return []
}

/** The period to use on this timeframe: the chosen one, else the shortest offered. */
export function effectiveVwapPeriod(
  tf: Timeframe,
  period: VwapPeriod
): VwapPeriod | null {
  const offered = vwapPeriodsFor(tf)
  if (offered.includes(period)) return period
  return offered[0] ?? null
}

const DAY = 86400

/** Key of the broker-calendar period a bar opens in (bar.server is broker time read as UTC). */
export function periodKey(server: number, period: VwapPeriod) {
  const day = Math.floor(server / DAY)
  if (period === 'day') return day
  // 1970-01-01 was a Thursday: shifting by 3 days makes weeks start on Monday
  if (period === 'week') return Math.floor((day + 3) / 7)
  const d = new Date(server * 1000)
  return d.getUTCFullYear() * 12 + d.getUTCMonth()
}

/** One point per bar. */
export function computeVwap(bars: Candle[], period: VwapPeriod): VwapPoint[] {
  const out: VwapPoint[] = []
  let key: number | null = null
  let start = 0
  let sumV = 0
  let sumPV = 0
  let sumP2V = 0
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    const k = periodKey(b.server, period)
    if (k !== key) {
      key = k
      start = i
      sumV = sumPV = sumP2V = 0
    }
    const price = (b.high + b.low + b.close) / 3
    // A bar with no ticks recorded still counts, with a weight of one
    const v = b.volume > 0 ? b.volume : 1
    sumV += v
    sumPV += price * v
    sumP2V += price * price * v
    const vwap = sumPV / sumV
    const variance = sumP2V / sumV - vwap * vwap
    out.push({ vwap, sd: Math.sqrt(Math.max(0, variance)), start })
  }
  return out
}
