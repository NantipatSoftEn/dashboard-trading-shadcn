/**
 * "PA กลับตัว" statistics (agreed 2026-12-15, /gold-stats ?tab=pa):
 * - A PA is every PA แท่งคู่ on the chart (rule 5 of setups.ts), whatever the other
 *   rules say. Buy: a red bar then a green bar that closes above the red's High, both
 *   bodies at least `bodyAtr` × ATR14. Sell is the mirror: green then red closing below
 *   the green's Low.
 * - P = open of the second bar (the reversal support for Buy, resistance for Sell).
 *   L = the pair's extreme (lowest Low for Buy, highest High for Sell).
 * - Destroyed: a later bar touches P (a wick counts) within `lookahead` bars.
 *   Success: the window ends without a touch. Neither yet = pending.
 * - Run 1: from the PA close to the furthest High (Buy) reached before the bar that
 *   touches P, within the window. The touching bar is left out: its High may have come
 *   after the touch.
 * - Run 2: from the PA close to the furthest High (Buy) up to and including the next
 *   PA of the other side, whether P was touched or not. Pending until that PA forms.
 * Pure functions, no React.
 */
import { type Candle } from './candles'
import { atr } from './phases'

export type PaParams = {
  /** Both bars' body at least this many ATR14 */
  bodyAtr: number
  /** Bars after the PA in which a touch of P counts */
  lookahead: number
}

export const DEFAULT_PA_PARAMS: PaParams = { bodyAtr: 1, lookahead: 20 }
export const MAX_PA_LOOKAHEAD = 500

export type PaEvent = {
  /** Index of the PA's second bar (the green bar of a Buy) */
  index: number
  buy: boolean
  /** Open of the second bar */
  p: number
  /** Lowest Low (Buy) / highest High (Sell) of the pair */
  l: number
  /** Close of the second bar, where the runs are measured from */
  entry: number
  /** Index of the first bar that touched P within the window, else -1 */
  touchIdx: number
  destroyed: boolean
  /** Price went past L within the window */
  brokeL: boolean
  /** Not destroyed and the window has not ended */
  pending: boolean
  /** Run 1 in points, ≥ 0 */
  run: number
  /** Index of the bar with the run-1 extreme, or -1 when the run is 0 */
  runIdx: number
  /** Index of the next opposite PA (its second bar), or -1 when none yet */
  nextIdx: number
  /** Run 2 in points; null while no opposite PA has formed */
  run2: number | null
  /** Index of the bar with the run-2 extreme */
  run2Idx: number
  /** Bars from the PA to the next opposite PA */
  bars2: number | null
}

const body = (c: Candle) => Math.abs(c.close - c.open)

/** +1 Buy PA, -1 Sell PA, 0 none, for each bar (the pair's second bar). */
export function paSides(candles: Candle[], bodyAtr: number): number[] {
  const a = atr(candles)
  return candles.map((b, i) => {
    if (i === 0) return 0
    const prev = candles[i - 1]
    if (body(b) < bodyAtr * a[i] || body(prev) < bodyAtr * a[i - 1]) return 0
    if (prev.close < prev.open && b.close > b.open && b.close > prev.high)
      return 1
    if (prev.close > prev.open && b.close < b.open && b.close < prev.low)
      return -1
    return 0
  })
}

/** Every PA with its outcome, oldest first. */
export function paEvents(
  candles: Candle[],
  point: number,
  params: PaParams = DEFAULT_PA_PARAMS
): PaEvent[] {
  const sides = paSides(candles, params.bodyAtr)
  const last = candles.length - 1
  // Next Buy / Sell PA index after each bar, scanned from the end
  const nextBuy = new Array<number>(candles.length)
  const nextSell = new Array<number>(candles.length)
  let nb = -1
  let ns = -1
  for (let i = last; i >= 0; i--) {
    nextBuy[i] = nb
    nextSell[i] = ns
    if (sides[i] === 1) nb = i
    if (sides[i] === -1) ns = i
  }

  const events: PaEvent[] = []
  for (let i = 1; i <= last; i++) {
    const side = sides[i]
    if (!side) continue
    const buy = side === 1
    const c = candles[i]
    const prev = candles[i - 1]
    const p = c.open
    const l = buy ? Math.min(c.low, prev.low) : Math.max(c.high, prev.high)
    const entry = c.close
    const end = Math.min(last, i + params.lookahead)
    // Favourable distance of a bar from the entry, in price
    const fav = (b: Candle) => (buy ? b.high - entry : entry - b.low)

    let touchIdx = -1
    let brokeL = false
    let best = 0
    let runIdx = -1
    for (let j = i + 1; j <= end; j++) {
      const b = candles[j]
      if (buy ? b.low < l : b.high > l) brokeL = true
      if (touchIdx < 0) {
        if (buy ? b.low <= p : b.high >= p) touchIdx = j
        else if (fav(b) > best) {
          best = fav(b)
          runIdx = j
        }
      }
    }
    const destroyed = touchIdx >= 0
    const pending = !destroyed && i + params.lookahead > last

    const nextIdx = (buy ? nextSell : nextBuy)[i]
    let run2: number | null = null
    let run2Idx = -1
    if (nextIdx >= 0) {
      let b2 = 0
      for (let j = i + 1; j <= nextIdx; j++) {
        if (fav(candles[j]) > b2) {
          b2 = fav(candles[j])
          run2Idx = j
        }
      }
      run2 = b2 / point
    }

    events.push({
      index: i,
      buy,
      p,
      l,
      entry,
      touchIdx,
      destroyed,
      brokeL,
      pending,
      run: best / point,
      runIdx,
      nextIdx,
      run2,
      run2Idx,
      bars2: nextIdx >= 0 ? nextIdx - i : null,
    })
  }
  return events
}

export type Spread = { n: number; avg: number | null; median: number | null }

export function spread(values: number[]): Spread {
  if (!values.length) return { n: 0, avg: null, median: null }
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return {
    n: s.length,
    avg: s.reduce((t, v) => t + v, 0) / s.length,
    median: s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2,
  }
}

export type PaSummary = {
  count: number
  pending: number
  /** count − pending */
  done: number
  destroyed: number
  success: number
  brokeL: number
  /** % of done */
  destroyedPct: number | null
  successPct: number | null
  brokeLPct: number | null
  /** Run 1 of successful PAs */
  runSuccess: Spread
  /** Run 1 of every finished PA (destroyed + success) */
  runAll: Spread
  /** Run 2 of PAs that have an opposite PA after them */
  run2: Spread
  bars2: Spread
}

export function summarizePa(events: PaEvent[]): PaSummary {
  const done = events.filter((e) => !e.pending)
  const destroyed = done.filter((e) => e.destroyed).length
  const success = done.length - destroyed
  const brokeL = done.filter((e) => e.brokeL).length
  const pct = (v: number) => (done.length ? (v / done.length) * 100 : null)
  const with2 = events.filter((e) => e.run2 !== null)
  return {
    count: events.length,
    pending: events.length - done.length,
    done: done.length,
    destroyed,
    success,
    brokeL,
    destroyedPct: pct(destroyed),
    successPct: pct(success),
    brokeLPct: pct(brokeL),
    runSuccess: spread(done.filter((e) => !e.destroyed).map((e) => e.run)),
    runAll: spread(done.map((e) => e.run)),
    run2: spread(with2.map((e) => e.run2!)),
    bars2: spread(with2.map((e) => e.bars2!)),
  }
}

export type PaStats = {
  events: PaEvent[]
  buy: PaSummary
  sell: PaSummary
  all: PaSummary
}

/**
 * PAs whose second bar is inside [from, to] (broker time, inclusive) and kept by
 * `keep`; their outcomes still look at every later bar.
 */
export function paStats(
  candles: Candle[],
  point: number,
  params: PaParams = DEFAULT_PA_PARAMS,
  from?: number,
  to?: number,
  keep?: (index: number) => boolean
): PaStats {
  const events = paEvents(candles, point, params).filter((e) => {
    const t = candles[e.index].server
    if (from !== undefined && t < from) return false
    if (to !== undefined && t > to) return false
    return !keep || keep(e.index)
  })
  return {
    events,
    buy: summarizePa(events.filter((e) => e.buy)),
    sell: summarizePa(events.filter((e) => !e.buy)),
    all: summarizePa(events),
  }
}
