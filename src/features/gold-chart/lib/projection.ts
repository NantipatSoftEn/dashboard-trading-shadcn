/**
 * Faded "projection" drawn ahead of the last bar on /gold-chart.
 *
 * Rule (from the 2026-12-13 wick/sweep study, see blog post
 * 2026-12-13-price-seeks-wicks): look at how the reference period (yesterday, or the
 * last W1 bar on W1) CLOSED against the period before it.
 *   - closed above that period's high  -> bias up   (next period usually makes a new high)
 *   - closed below that period's low   -> bias down
 *   - otherwise                        -> no bias
 * The odds are measured live from the bars loaded on the chart, so they follow the data.
 * Pure functions, no React.
 */
import { type Candle, type Timeframe } from './candles'

const DAY = 86400

export type Bias = 'up' | 'down' | 'none'

/** One day (intraday TFs and D1) or one week (W1) */
export type Period = {
  key: number
  /** Broker-clock start and end (end exclusive), epoch seconds read as UTC */
  start: number
  end: number
  open: number
  high: number
  low: number
  close: number
}

export type BiasOdds = {
  /** Periods in history that had this bias */
  n: number
  /** Share of them where the next period broke the reference high / low */
  breakHigh: number
  breakLow: number
  /** Median move past the reference high / low when it broke, × reference range */
  extHigh: number
  extLow: number
}

export type Projection = {
  bias: Bias
  /** Reference period (the one whose close sets the bias) and the one before it */
  ref: Period
  prev: Period
  /** Period being projected; high/low so far when it has started */
  current: {
    start: number
    end: number
    high: number | null
    low: number | null
  }
  odds: BiasOdds
  /** Price the up / down branch heads for, then ends at */
  up: { level: number; target: number; hit: boolean }
  down: { level: number; target: number; hit: boolean }
}

/** Timeframes the projection supports (MN1 has too few bars to measure) */
export const projectionSupported = (tf: Timeframe) => tf !== 'MN1'

const weekday = (server: number) => new Date(server * 1000).getUTCDay()
const isWeekend = (server: number) => {
  const d = weekday(server)
  return d === 0 || d === 6
}

/** Groups bars into broker days (W1: one period per bar). Weekend stubs are dropped. */
export function buildPeriods(candles: Candle[], tf: Timeframe): Period[] {
  if (tf === 'W1') {
    return candles.map((c) => ({
      key: c.server,
      start: c.server,
      end: c.server + 7 * DAY,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }))
  }
  const out: Period[] = []
  for (const c of candles) {
    if (isWeekend(c.server)) continue
    const key = Math.floor(c.server / DAY)
    const last = out[out.length - 1]
    if (last && last.key === key) {
      last.high = Math.max(last.high, c.high)
      last.low = Math.min(last.low, c.low)
      last.close = c.close
    } else {
      out.push({
        key,
        start: key * DAY,
        end: (key + 1) * DAY,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })
    }
  }
  return out
}

export function biasOf(ref: Period, prev: Period): Bias {
  if (ref.close > prev.high) return 'up'
  if (ref.close < prev.low) return 'down'
  return 'none'
}

function median(xs: number[]) {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Odds per bias, measured on complete periods only (the last one is left out). */
export function measureOdds(periods: Period[]): Record<Bias, BiasOdds> {
  const acc: Record<
    Bias,
    { n: number; hi: number; lo: number; extHi: number[]; extLo: number[] }
  > = {
    up: { n: 0, hi: 0, lo: 0, extHi: [], extLo: [] },
    down: { n: 0, hi: 0, lo: 0, extHi: [], extLo: [] },
    none: { n: 0, hi: 0, lo: 0, extHi: [], extLo: [] },
  }
  for (let i = 2; i < periods.length - 1; i++) {
    const prev = periods[i - 2]
    const ref = periods[i - 1]
    const next = periods[i]
    const range = ref.high - ref.low
    if (range <= 0) continue
    const a = acc[biasOf(ref, prev)]
    a.n++
    if (next.high > ref.high) {
      a.hi++
      a.extHi.push((next.high - ref.high) / range)
    }
    if (next.low < ref.low) {
      a.lo++
      a.extLo.push((ref.low - next.low) / range)
    }
  }
  const done = (a: (typeof acc)[Bias]): BiasOdds => ({
    n: a.n,
    breakHigh: a.n ? a.hi / a.n : 0,
    breakLow: a.n ? a.lo / a.n : 0,
    extHigh: median(a.extHi),
    extLow: median(a.extLo),
  })
  return { up: done(acc.up), down: done(acc.down), none: done(acc.none) }
}

/** Start of the broker day after `key`, skipping the weekend */
function nextWeekdayStart(end: number) {
  let s = end
  while (isWeekend(s)) s += DAY
  return s
}

/**
 * Projection for the period in progress, or for the next one when the last loaded
 * period is already over. `nowUtc` is the wall clock (epoch seconds, UTC).
 */
export function computeProjection(
  candles: Candle[],
  tf: Timeframe,
  nowUtc: number
): Projection | null {
  if (!projectionSupported(tf) || candles.length < 3) return null
  const periods = buildPeriods(candles, tf)
  if (periods.length < 4) return null
  const last = candles[candles.length - 1]
  const nowServer = nowUtc + (last.server - last.utc)
  const lastP = periods[periods.length - 1]
  const odds = measureOdds(periods)

  let ref: Period
  let prev: Period
  let current: Projection['current']
  if (nowServer < lastP.end) {
    // The last period is still running: project the rest of it
    ref = periods[periods.length - 2]
    prev = periods[periods.length - 3]
    current = {
      start: lastP.start,
      end: lastP.end,
      high: lastP.high,
      low: lastP.low,
    }
  } else {
    ref = lastP
    prev = periods[periods.length - 2]
    const len = lastP.end - lastP.start
    const start = tf === 'W1' ? lastP.end : nextWeekdayStart(lastP.end)
    current = { start, end: start + len, high: null, low: null }
  }

  const bias = biasOf(ref, prev)
  const o = odds[bias]
  const range = ref.high - ref.low
  const upTarget = ref.high + o.extHigh * range
  const downTarget = ref.low - o.extLow * range
  const upHit = current.high !== null && current.high > ref.high
  const downHit = current.low !== null && current.low < ref.low
  return {
    bias,
    ref,
    prev,
    current,
    odds: o,
    up: {
      level: ref.high,
      target: Math.max(upTarget, current.high ?? upTarget),
      hit: upHit,
    },
    down: {
      level: ref.low,
      target: Math.min(downTarget, current.low ?? downTarget),
      hit: downHit,
    },
  }
}

export const TF_SECONDS: Record<Timeframe, number> = {
  M15: 900,
  H1: 3600,
  H4: 4 * 3600,
  D1: DAY,
  W1: 7 * DAY,
  MN1: 30 * DAY,
}

/** D1/W1 project one bar; draw the ghost over a few slots so it can be seen */
const MIN_STEPS = 6

export type PathPoint = { time: number; value: number }

/**
 * Ghost path of one branch in chart (display) time: from the last close, reach `level`
 * halfway through what is left of the period, end at `target` when it closes.
 * At least MIN_STEPS slots wide, so on D1/W1 the width is only a drawing aid.
 */
export function branchPath(
  lastDisplay: number,
  lastClose: number,
  /** Display times at which the projected period starts and ends */
  startDisplay: number,
  endDisplay: number,
  tf: Timeframe,
  level: number,
  target: number,
  hit: boolean
): PathPoint[] {
  const step = TF_SECONDS[tf]
  // Bars are evenly spaced on the chart, so a weekend gap adds nothing: count only
  // the bars of the projected period that are still to come
  const from = Math.max(lastDisplay, startDisplay - step)
  const steps = Math.min(
    200,
    Math.max(MIN_STEPS, Math.ceil((endDisplay - from) / step))
  )
  const times: number[] = []
  let t = Math.max(lastDisplay, startDisplay - step)
  for (let i = 1; i <= steps; i++) {
    t += step
    // D1 bars skip the weekend so the ghost lines up with real trading days
    if (tf === 'D1') while (isWeekend(t)) t += DAY
    times.push(t)
  }
  const mid = hit ? 0 : Math.max(1, Math.floor(steps / 2))
  const pts: PathPoint[] = [{ time: lastDisplay, value: lastClose }]
  times.forEach((time, i) => {
    const k = i + 1
    let value: number
    if (k <= mid) value = lastClose + ((level - lastClose) * k) / mid
    else {
      const from = mid === 0 ? lastClose : level
      value = from + ((target - from) * (k - mid)) / (steps - mid)
    }
    pts.push({ time, value })
  })
  return pts
}
