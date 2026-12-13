/**
 * "กฎ 8 ข้อการ Entry Buy/Sell" from Army's Acme Traderist notes (pages 8-9),
 * as written on the /entry-rules page, example 1 (agreed with Army
 * 2026-12-13). Pure functions, no React.
 *
 * The rules (Buy; Sell is the mirror image):
 *  ref  red bar whose body is the longest of the last `bodyBars` bars and
 *       >= `bodyAtr` x ATR: T = its open (top), B = its close, W = its low.
 *       R = open of the previous big red bar above T, S2 = open of the
 *       previous big green bar below W.
 *  1    เลยรับ              a bar closes below B
 *  2    ผ่านไส้              price trades below W
 *  3    ทำ Low              the lowest low L, confirmed by a higher low after it
 *  4    ไม่ถึงอีกรับ          L stays above S2 (else the setup fails)
 *  5    PA แท่งคู่            long red then long green closing above its high;
 *                           P = the green open, the reversal support
 *  6    ชนต้านสำคัญ ทะลุ      a bar reaches T and closes above it
 *  7    ย่อตัวไม่ชนรับกลับตัว   a red pullback bar; no bar touches P or R
 *  8    วาง Buy Limit        a green bar closes above the previous high:
 *                           Buy Limit at its low
 * The limit fills when a later bar trades down to it; it is cancelled when
 * price reaches R first or the window (`maxBars` after the reference) ends.
 * After the fill: SL = P, TP = R, no spread buffer (กฎเหล็ก, Army).
 */
import { atr, type OhlcBar } from './phases'

export type SetupSide = 'buy' | 'sell'
type SetupOutcome = 'tp' | 'sl' | 'open'

export type SetupParams = {
  /** Breaking a line counts only past it by this many ATR */
  tolAtr: number
  /** Steps 1 to 8 and the fill must happen within this many bars */
  maxBars: number
  /** Reference: its body is the longest of this many bars (itself included) */
  bodyBars: number
  /** Reference: body at least this many ATR */
  bodyAtr: number
  /** Step 5: both bars of the PA pair have a body of at least this many ATR */
  paAtr: number
}

/** Defaults agreed with Army, 2026-12-13. */
export const DEFAULT_SETUP_PARAMS: SetupParams = {
  tolAtr: 0.1,
  maxBars: 30,
  bodyBars: 20,
  bodyAtr: 1,
  paAtr: 1,
}

/** How far back R and S2 are looked for */
const LOOKBACK = 100

export const SETUP_STEPS = [
  { buy: 'เลยรับ', sell: 'เลยต้าน' },
  { buy: 'ผ่านไส้', sell: 'ผ่านไส้' },
  { buy: 'ทำ Low', sell: 'ทำ High' },
  { buy: 'ไม่ถึงอีกรับ', sell: 'ไม่ถึงอีกต้าน' },
  { buy: 'PA แท่งคู่ Buy', sell: 'PA แท่งคู่ Sell' },
  { buy: 'ชนต้านสำคัญ ทะลุ', sell: 'ชนรับสำคัญ ทะลุ' },
  { buy: 'ย่อตัวไม่ชนแนวรับกลับตัว', sell: 'ยกตัวไม่ชนแนวต้านกลับตัว' },
  { buy: 'วาง Buy Limit', sell: 'วาง Sell Limit' },
] as const

export type Setup = {
  side: SetupSide
  /** Reference bar */
  refIdx: number
  /** Bar index of steps 1..8 (steps[7] = the bar the limit is placed on) */
  steps: number[]
  /** T: the important line of rule 6 (top of the red reference for buy) */
  level: number
  /** Reference wick W */
  wick: number
  /** R for buy, S for sell: the next line, also TP */
  target: number
  /** S2 for buy, R2 for sell, null if none */
  beyond: number | null
  /** P: open of the PA bar, the reversal support (resistance for sell) */
  support: number
  /** Bar where the limit filled */
  fillIdx: number
  /** = the limit price */
  entry: number
  sl: number
  tp: number
  outcome: SetupOutcome
  /** Bar where SL or TP was hit */
  exitIdx: number | null
  /** Result in points (to the last close while open) */
  points: number
}

/**
 * A setup still forming on the newest bars: steps done so far, none failed,
 * and its window has not run out yet. With all 8 steps, the limit waits.
 */
export type PendingSetup = {
  side: SetupSide
  refIdx: number
  /** Bar index of the steps reached so far (1 to 8 of them) */
  steps: number[]
  level: number
  wick: number
  target: number
  beyond: number | null
  /** P, once step 5 is done */
  support: number | null
  /** The limit price, once step 8 is done */
  limit: number | null
  /** Bars left in the window before the setup expires */
  barsLeft: number
}

type Found = {
  done: Omit<Setup, 'side'>[]
  pending: Omit<PendingSetup, 'side'>[]
}

const body = (b: OhlcBar) => Math.abs(b.close - b.open)
const isRed = (b: OhlcBar) => b.close < b.open
const isGreen = (b: OhlcBar) => b.close > b.open

/** Buy setups only. Sell setups run this on the bars turned upside down. */
function detectBuy(bars: OhlcBar[], params: SetupParams, point: number): Found {
  const n = bars.length
  const maxBars = Math.max(8, Math.round(params.maxBars))
  const bodyBars = Math.max(1, Math.round(params.bodyBars))
  const a = atr(bars)
  const out: Found['done'] = []
  const pending: Found['pending'] = []
  const seen = new Set<number>()

  for (let ri = 1; ri < n - 1; ri++) {
    const ref = bars[ri]
    if (!isRed(ref) || body(ref) < params.bodyAtr * a[ri]) continue
    let longest = true
    for (let k = Math.max(0, ri - bodyBars + 1); k < ri && longest; k++)
      if (body(bars[k]) > body(ref)) longest = false
    if (!longest) continue

    const T = ref.open
    const B = ref.close
    const W = ref.low

    // R: open of the previous big red bar above T; else the highest high
    // of the bars before the reference
    let R: number | null = null
    for (let k = ri - 1; k >= Math.max(0, ri - LOOKBACK); k--) {
      const x = bars[k]
      if (isRed(x) && body(x) >= a[k] && x.open > T) {
        R = x.open
        break
      }
    }
    if (R === null) {
      let hi = -Infinity
      for (let k = Math.max(0, ri - bodyBars); k < ri; k++)
        hi = Math.max(hi, bars[k].high)
      if (hi > T) R = hi
    }
    if (R === null) continue

    // S2: open of the previous big green bar below W
    let S2: number | null = null
    for (let k = ri - 1; k >= Math.max(0, ri - LOOKBACK); k--) {
      const x = bars[k]
      if (isGreen(x) && body(x) >= a[k] && x.open < W) {
        S2 = x.open
        break
      }
    }

    const lastIdx = ri + maxBars
    const last = Math.min(n - 1, lastIdx)
    const steps: number[] = []
    let L = Infinity
    let Lidx = -1
    let P: number | null = null
    let limit: number | null = null
    let fillIdx = -1
    let failed = false

    for (let i = ri + 1; i <= last && !failed && fillIdx < 0; i++) {
      const b = bars[i]
      const tol = params.tolAtr * a[i]

      if (steps.length === 8) {
        // Waiting for the limit
        if (b.low <= limit!) fillIdx = i
        else if (b.high >= R) failed = true // ran to R: nothing left
        continue
      }

      if (steps.length === 0) {
        if (b.close < B - tol) steps.push(i)
        else continue
      }
      // Track the lowest low until step 6. A new low after step 3 moves
      // step 3 there and asks for a new higher low and a new PA.
      if (steps.length <= 5 && b.low < L) {
        L = b.low
        Lidx = i
        if (steps.length > 2) {
          steps.length = 2
          P = null
        }
      }
      if (S2 !== null && L <= S2 + tol) {
        failed = true // reached the older support: rule 4 broken
        break
      }
      if (steps.length === 1 && L < W) steps.push(Lidx) // 2 ผ่านไส้
      if (steps.length === 2 && i > Lidx && b.low > L) {
        steps.push(Lidx) // 3 ทำ Low, confirmed by a higher low
        steps.push(i) // 4 ไม่ถึงอีกรับ: checked above on every bar
      }
      if (steps.length === 4) {
        const prev = bars[i - 1]
        if (
          i > Lidx &&
          isGreen(b) &&
          b.close > prev.high &&
          body(b) >= params.paAtr * a[i] &&
          isRed(prev) &&
          body(prev) >= params.paAtr * a[i - 1]
        ) {
          steps.push(i) // 5 PA แท่งคู่
          P = b.open
        }
        continue
      }
      if (steps.length === 5) {
        if (b.high >= T && b.close > T) steps.push(i) // 6 ชนต้านสำคัญ ทะลุ
        continue
      }
      // Steps 7 and 8: no bar may touch P or R
      if (b.low <= P! + tol || b.high >= R - tol) {
        failed = true
        break
      }
      if (steps.length === 6) {
        if (isRed(b)) steps.push(i) // 7 ย่อตัว
        continue
      }
      if (steps.length === 7) {
        if (isGreen(b) && b.close > bars[i - 1].high) {
          steps.push(i) // 8 ปิดกลับขึ้น: Buy Limit at its low
          limit = b.low
        }
      }
    }

    if (failed || steps.length === 0) continue
    if (fillIdx < 0) {
      // Still forming (or the limit still waiting) on the newest bars
      if (lastIdx >= n - 1)
        pending.push({
          refIdx: ri,
          steps: [...steps],
          level: T,
          wick: W,
          target: R,
          beyond: S2,
          support: P,
          limit,
          barsLeft: lastIdx - (n - 1),
        })
      continue
    }
    if (seen.has(steps[7])) continue
    seen.add(steps[7])
    const entry = limit!
    const sl = P!
    const tp = R
    if (!(tp > entry && sl < entry)) continue

    // Walk forward from the fill bar: SL first when one bar touches both
    let outcome: SetupOutcome = 'open'
    let exitIdx: number | null = null
    for (let k = fillIdx; k < n; k++) {
      if (bars[k].low <= sl) {
        outcome = 'sl'
        exitIdx = k
        break
      }
      if (k > fillIdx && bars[k].high >= tp) {
        outcome = 'tp'
        exitIdx = k
        break
      }
    }
    const exitPrice =
      outcome === 'tp' ? tp : outcome === 'sl' ? sl : bars[n - 1].close
    out.push({
      refIdx: ri,
      steps,
      level: T,
      wick: W,
      target: R,
      beyond: S2,
      support: sl,
      fillIdx,
      entry,
      sl,
      tp,
      outcome,
      exitIdx,
      points: (exitPrice - entry) / point,
    })
  }
  return { done: out, pending }
}

const flip = (b: OhlcBar): OhlcBar => ({
  open: -b.open,
  high: -b.low,
  low: -b.high,
  close: -b.close,
})

const neg = (v: number | null) => (v === null ? null : -v)

/** All filled Buy and Sell setups, oldest signal first. */
export function detectSetups(
  bars: OhlcBar[],
  point: number,
  params: SetupParams = DEFAULT_SETUP_PARAMS
): Setup[] {
  if (bars.length < 10 || !(point > 0)) return []
  const p = { ...DEFAULT_SETUP_PARAMS, ...params }
  const buys = detectBuy(bars, p, point).done.map(
    (s): Setup => ({ ...s, side: 'buy' })
  )
  const sells = detectBuy(bars.map(flip), p, point).done.map(
    (s): Setup => ({
      ...s,
      side: 'sell',
      level: -s.level,
      wick: -s.wick,
      target: -s.target,
      beyond: neg(s.beyond),
      support: -s.support,
      entry: -s.entry,
      sl: -s.sl,
      tp: -s.tp,
    })
  )
  return [...buys, ...sells].sort((x, y) => x.steps[7] - y.steps[7])
}

/**
 * Setups still forming at the newest bar, most advanced first (more steps,
 * then the newest step). Sell ones come from the bars turned upside down.
 */
export function detectPendingSetups(
  bars: OhlcBar[],
  point: number,
  params: SetupParams = DEFAULT_SETUP_PARAMS
): PendingSetup[] {
  if (bars.length < 10 || !(point > 0)) return []
  const p = { ...DEFAULT_SETUP_PARAMS, ...params }
  const buys = detectBuy(bars, p, point).pending.map(
    (s): PendingSetup => ({ ...s, side: 'buy' })
  )
  const sells = detectBuy(bars.map(flip), p, point).pending.map(
    (s): PendingSetup => ({
      ...s,
      side: 'sell',
      level: -s.level,
      wick: -s.wick,
      target: -s.target,
      beyond: neg(s.beyond),
      support: neg(s.support),
      limit: neg(s.limit),
    })
  )
  return [...buys, ...sells].sort(
    (x, y) =>
      y.steps.length - x.steps.length ||
      y.steps[y.steps.length - 1] - x.steps[x.steps.length - 1] ||
      y.refIdx - x.refIdx
  )
}

export type SetupStats = {
  count: number
  tp: number
  sl: number
  open: number
  /** TP share of closed setups, % */
  winPct: number | null
  avgWin: number | null
  avgLoss: number | null
  /** Sum of points of closed setups */
  totalPoints: number
}

export function setupStats(setups: Setup[]): SetupStats {
  const wins = setups.filter((s) => s.outcome === 'tp')
  const losses = setups.filter((s) => s.outcome === 'sl')
  const closed = wins.length + losses.length
  const mean = (xs: Setup[]) =>
    xs.length ? xs.reduce((t, s) => t + s.points, 0) / xs.length : null
  return {
    count: setups.length,
    tp: wins.length,
    sl: losses.length,
    open: setups.length - closed,
    winPct: closed ? (wins.length / closed) * 100 : null,
    avgWin: mean(wins),
    avgLoss: mean(losses),
    totalPoints: [...wins, ...losses].reduce((t, s) => t + s.points, 0),
  }
}
