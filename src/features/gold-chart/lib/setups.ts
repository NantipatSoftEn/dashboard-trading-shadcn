/**
 * "กฎ 8 ข้อการ Entry Buy/Sell" from Army's Acme Traderist notes (pages 8-9),
 * read as rules a program can check bar by bar. Pure functions, no React.
 *
 * The rules (Buy; Sell is the mirror image):
 *  ref  swing low bar: support S = bottom of its body, W = its low (wick)
 *  1    เลยรับ          a bar trades below S
 *  2    ผ่านไส้          price trades below W
 *  3    ทำ Low          the lowest low L of the move, confirmed by a higher low after it
 *  4    ไม่ถึงอีกรับ      L stays above the next support S2 (else the setup fails)
 *  5    PA กลับตัว       a green bar closes above the previous bar's high
 *  6    ชนต้าน ทะลุ      a bar reaches S (now resistance) and closes above it
 *  7    ไม่ถึงต้าน       the next bars stay below the next resistance R
 *  8    ปิดแท่ง เข้า     a bar dips back to S and closes above it -> Buy at its close
 * SL = below the step-8 bar's low, TP = below R, both by a spread buffer.
 */
import { atr, type OhlcBar } from './phases'

export type SetupSide = 'buy' | 'sell'
type SetupOutcome = 'tp' | 'sl' | 'open'

export type SetupParams = {
  /** A swing low/high is lower/higher than this many bars on each side */
  swing: number
  /** Breaking a line counts only past it by this many ATR */
  tolAtr: number
  /** Step 8: the dip counts as touching S within this many ATR */
  touchAtr: number
  /** Steps 1 to 8 must happen within this many bars */
  maxBars: number
  /** Spread buffer in points for SL and TP (the notes say +50) */
  bufferPts: number
}

/** Defaults written in the rules doc, 2026-12-10. */
export const DEFAULT_SETUP_PARAMS: SetupParams = {
  swing: 2,
  tolAtr: 0.1,
  touchAtr: 0.5,
  maxBars: 30,
  bufferPts: 50,
}

export const SETUP_STEPS = [
  { buy: 'เลยรับ', sell: 'เลยต้าน' },
  { buy: 'ผ่านไส้', sell: 'ผ่านไส้' },
  { buy: 'ทำ Low', sell: 'ทำ High' },
  { buy: 'ไม่ถึงอีกรับ', sell: 'ไม่ถึงอีกต้าน' },
  { buy: 'PA กลับตัว Buy', sell: 'PA กลับตัว Sell' },
  { buy: 'ดันขึ้นชนต้าน ทะลุ', sell: 'ย่อลงชนรับ ทะลุ' },
  { buy: 'ยกตัวไม่ถึงต้าน', sell: 'ย่อตัวไม่ถึงรับ' },
  { buy: 'ปิดแท่ง เข้า Buy', sell: 'ปิดแท่ง เข้า Sell' },
] as const

export type Setup = {
  side: SetupSide
  /** Reference swing bar */
  refIdx: number
  /** Bar index of steps 1..8 (steps[7] = entry bar) */
  steps: number[]
  /** The line: S for buy, R for sell */
  level: number
  /** Reference wick W */
  wick: number
  /** Next line the other way (R for buy, S for sell) */
  target: number
  /** Next line beyond the move (S2 for buy, R2 for sell), null if none */
  beyond: number | null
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
 * and its 30-bar window has not run out yet.
 */
export type PendingSetup = {
  side: SetupSide
  refIdx: number
  /** Bar index of the steps reached so far (1 to 7 of them) */
  steps: number[]
  level: number
  wick: number
  target: number
  beyond: number | null
  /** Bars left in the window before the setup expires */
  barsLeft: number
}

type Pivot = { idx: number; body: number }

/** Swing lows of bars, each known `swing` bars after it. */
function swingLows(bars: OhlcBar[], swing: number): Pivot[] {
  const out: Pivot[] = []
  for (let i = swing; i < bars.length - swing; i++) {
    let ok = true
    for (let k = 1; k <= swing && ok; k++) {
      if (bars[i - k].low <= bars[i].low || bars[i + k].low < bars[i].low)
        ok = false
    }
    if (ok) out.push({ idx: i, body: Math.min(bars[i].open, bars[i].close) })
  }
  return out
}

function swingHighs(bars: OhlcBar[], swing: number): Pivot[] {
  const out: Pivot[] = []
  for (let i = swing; i < bars.length - swing; i++) {
    let ok = true
    for (let k = 1; k <= swing && ok; k++) {
      if (bars[i - k].high >= bars[i].high || bars[i + k].high > bars[i].high)
        ok = false
    }
    if (ok) out.push({ idx: i, body: Math.max(bars[i].open, bars[i].close) })
  }
  return out
}

/** Buy setups only. Sell setups run this on the bars turned upside down. */
function detectBuy(
  bars: OhlcBar[],
  params: SetupParams,
  point: number
): { done: Omit<Setup, 'side'>[]; pending: Omit<PendingSetup, 'side'>[] } {
  const n = bars.length
  const swing = Math.max(1, Math.round(params.swing))
  const maxBars = Math.max(8, Math.round(params.maxBars))
  const buffer = params.bufferPts * point
  const a = atr(bars)
  const lows = swingLows(bars, swing)
  const highs = swingHighs(bars, swing)
  const out: Omit<Setup, 'side'>[] = []
  const pending: Omit<PendingSetup, 'side'>[] = []
  const seenEntry = new Set<number>()

  for (let li = 0; li < lows.length; li++) {
    const ref = lows[li]
    const S = ref.body
    const W = bars[ref.idx].low
    const start = ref.idx + swing + 1
    const last = Math.min(n - 1, start + maxBars - 1)
    if (start >= n) break

    // Next support below the reference wick (S2): nearest older swing low under W
    let S2: number | null = null
    for (let k = li - 1; k >= 0; k--) {
      if (bars[lows[k].idx].low < W) {
        S2 = lows[k].body
        break
      }
    }

    const steps: number[] = []
    let L = Infinity
    let Lidx = -1
    let R: number | null = null
    let failed = false

    for (let i = start; i <= last && !failed && steps.length < 8; i++) {
      const b = bars[i]
      const tol = params.tolAtr * a[i]
      const stage = steps.length

      if (stage === 0) {
        if (b.low < S - tol) {
          steps.push(i)
          // Next resistance: newest swing high known by now with its body above S
          for (let k = highs.length - 1; k >= 0; k--) {
            if (highs[k].idx + swing >= i) continue
            if (highs[k].body > S) {
              R = highs[k].body
              break
            }
          }
          if (R === null) failed = true
        } else continue
      }
      // Track the lowest low until price is back at S (step 6). A new low
      // after step 3 moves step 3 there and asks for a new higher low.
      if (steps.length <= 5 && b.low < L) {
        L = b.low
        Lidx = i
        if (steps.length > 2) steps.length = 2
      }
      if (S2 !== null && L <= S2 + tol) {
        failed = true // reached the next support: rule 4 broken
        break
      }
      if (steps.length === 1 && L < W) steps.push(Lidx) // 2 ผ่านไส้
      if (steps.length === 2 && i > Lidx && b.low > L) {
        steps.push(Lidx) // 3 ทำ Low, confirmed by a higher low
        steps.push(i) // 4 ไม่ถึงอีกรับ: checked above on every bar
      } else if (
        steps.length === 2 &&
        i === Lidx &&
        i > 0 &&
        b.close > b.open &&
        b.close > bars[i - 1].high
      ) {
        // The low bar itself turns: it leaves its wick and closes above the
        // previous high (the textbook's H1 example, 7 Nov 2023), so 3-5 on one bar
        steps.push(i, i, i)
      }
      if (steps.length === 4) {
        const prev = bars[i - 1]
        if (i > Lidx && b.close > b.open && b.close > prev.high) steps.push(i)
        else continue
      }
      if (steps.length === 5) {
        if (b.high >= S && b.close > S) steps.push(i)
        else continue
        continue // step 7 starts on the next bar
      }
      if (steps.length === 6) {
        if (R !== null && b.high >= R - tol) {
          failed = true // reached resistance: nothing left to take
          break
        }
        if (b.close < S - tol) {
          failed = true // fell back under S
          break
        }
        steps.push(i) // 7 ยกตัวแต่ไม่ถึงต้าน
      }
      if (steps.length === 7) {
        const touch = params.touchAtr * a[i]
        if (b.low <= S + touch && b.close > S) {
          steps.push(i) // 8 ปิดแท่ง: dipped to S and held
        }
      }
    }

    // Still forming on the newest bars: the window reaches the last bar
    if (
      !failed &&
      R !== null &&
      steps.length >= 1 &&
      steps.length < 8 &&
      start + maxBars - 1 >= n - 1
    ) {
      pending.push({
        refIdx: ref.idx,
        steps: [...steps],
        level: S,
        wick: W,
        target: R,
        beyond: S2,
        barsLeft: start + maxBars - 1 - (n - 1),
      })
    }
    if (failed || steps.length < 8 || R === null) continue
    const entryIdx = steps[7]
    if (seenEntry.has(entryIdx)) continue
    const entry = bars[entryIdx].close
    const sl = bars[entryIdx].low - buffer
    const tp = R - buffer
    if (!(tp > entry && sl < entry)) continue
    seenEntry.add(entryIdx)

    // Walk forward: SL first when one bar touches both (worst case)
    let outcome: SetupOutcome = 'open'
    let exitIdx: number | null = null
    for (let k = entryIdx + 1; k < n; k++) {
      if (bars[k].low <= sl) {
        outcome = 'sl'
        exitIdx = k
        break
      }
      if (bars[k].high >= tp) {
        outcome = 'tp'
        exitIdx = k
        break
      }
    }
    const exitPrice =
      outcome === 'tp' ? tp : outcome === 'sl' ? sl : bars[n - 1].close
    out.push({
      refIdx: ref.idx,
      steps,
      level: S,
      wick: W,
      target: R,
      beyond: S2,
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

/** All Buy and Sell setups, oldest entry first. */
export function detectSetups(
  bars: OhlcBar[],
  point: number,
  params: SetupParams = DEFAULT_SETUP_PARAMS
): Setup[] {
  if (bars.length < 10 || !(point > 0)) return []
  const buys = detectBuy(bars, params, point).done.map(
    (s): Setup => ({ ...s, side: 'buy' })
  )
  const sells = detectBuy(bars.map(flip), params, point).done.map(
    (s): Setup => ({
      ...s,
      side: 'sell',
      level: -s.level,
      wick: -s.wick,
      target: -s.target,
      beyond: s.beyond === null ? null : -s.beyond,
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
  const buys = detectBuy(bars, params, point).pending.map(
    (s): PendingSetup => ({ ...s, side: 'buy' })
  )
  const sells = detectBuy(bars.map(flip), params, point).pending.map(
    (s): PendingSetup => ({
      ...s,
      side: 'sell',
      level: -s.level,
      wick: -s.wick,
      target: -s.target,
      beyond: s.beyond === null ? null : -s.beyond,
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
