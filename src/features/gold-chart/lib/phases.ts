/**
 * Interbank price delivery phases (Consolidation → Expansion → Retracement /
 * Reversal) for /gold-chart. Pure functions, no React.
 *
 * Every bar gets exactly one phase. The rules use hindsight (a leg's extreme
 * is only known once price pulls away from it), so the newest few bars can
 * change colour when new bars arrive; older bars stay fixed.
 */

/** Bar shape the detector needs (Candle and CandleRow both fit). */
export type OhlcBar = { open: number; high: number; low: number; close: number }

export const PHASES = [
  'consolidation',
  'expansion',
  'retracement',
  'reversal',
] as const
export type Phase = (typeof PHASES)[number]

/** +1 = up leg, -1 = down leg, 0 = no direction (consolidation). */
export type PhaseDir = 1 | -1 | 0

export type PhaseBar = { phase: Phase; dir: PhaseDir }

/** A consolidation range, bar indexes inclusive. */
export type PhaseBox = {
  from: number
  to: number
  high: number
  low: number
  /** 50% of the range */
  eq: number
}

export type PhaseResult = { bars: PhaseBar[]; boxes: PhaseBox[] }

export type PhaseParams = {
  /** Consolidation: at least this many bars in a row ... */
  consMinBars: number
  /** ... whose total range is at most this many ATR */
  consMaxAtr: number
  /** Displacement: a body of at least this many ATR in the breakout direction ... */
  dispMinAtr: number
  /** ... within this many bars of the breakout close */
  dispWithin: number
}

/** Defaults agreed with Army on 2026-12-10. */
export const DEFAULT_PHASE_PARAMS: PhaseParams = {
  consMinBars: 6,
  consMaxAtr: 2.5,
  dispMinAtr: 1.0,
  dispWithin: 3,
}

export const ATR_PERIOD = 14

export const PHASE_INFO: Record<
  Phase,
  { label: string; rule: string; color: string }
> = {
  consolidation: {
    label: 'พักตัว (Consolidation)',
    rule: 'แกว่งในกรอบแคบ: อย่างน้อย N แท่งที่ High−Low รวมไม่เกิน k×ATR เส้นประ = Equilibrium (50%)',
    color: '#71717a',
  },
  expansion: {
    label: 'ขยายตัว (Expansion)',
    rule: 'ปิดนอกกรอบ + มีแท่ง Displacement (body ≥ k×ATR) ภายในไม่กี่แท่ง จนถึงจุดสุดของขา',
    color: '#16a34a',
  },
  retracement: {
    label: 'ย่อตัว (Retracement)',
    rule: 'ย่อกลับจากจุดสุดของขา แต่ยังไม่ปิดเลยจุดกำเนิดของขา',
    color: '#eab308',
  },
  reversal: {
    label: 'กลับตัว (Reversal)',
    rule: 'จากจุดสุดของขา (กวาด Liquidity) ย่อจนปิดเลยจุดกำเนิดของขาไปอีกฝั่ง',
    color: '#a855f7',
  },
}

/** Background colour of a phase band. Expansion is green up / red down. */
export function phaseColor(p: PhaseBar) {
  if (p.phase === 'expansion' && p.dir === -1) return '#dc2626'
  return PHASE_INFO[p.phase].color
}

/** Average true range (Wilder), seeded with the simple mean of the first bars. */
export function atr(bars: OhlcBar[], period = ATR_PERIOD): number[] {
  const out: number[] = []
  let value = 0
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    const prevClose = i > 0 ? bars[i - 1].close : b.close
    const tr = Math.max(
      b.high - b.low,
      Math.abs(b.high - prevClose),
      Math.abs(b.low - prevClose)
    )
    value =
      i < period
        ? (value * i + tr) / (i + 1)
        : (value * (period - 1) + tr) / period
    out.push(value)
  }
  return out
}

type Leg = {
  dir: 1 | -1
  /** Price the leg started from; closing past it is a reversal */
  origin: number
  /** First bar of the leg */
  start: number
  extreme: number
  extremeIdx: number
}

type State =
  | { kind: 'seek' }
  | { kind: 'cons'; box: PhaseBox }
  | { kind: 'exp'; leg: Leg }
  | { kind: 'ret'; leg: Leg; pull: number; pullIdx: number }

/** Copy of a state that later steps cannot change. */
function cloneState(s: State): State {
  if (s.kind === 'seek') return s
  if (s.kind === 'cons') return { kind: 'cons', box: { ...s.box } }
  if (s.kind === 'exp') return { kind: 'exp', leg: { ...s.leg } }
  return { ...s, leg: { ...s.leg } }
}

type StepContext = {
  /** Bars from this index on are not known yet (displacement cannot look there) */
  limit: number
  set: (from: number, to: number, phase: Phase, dir: PhaseDir) => void
  onBox: (box: PhaseBox) => void
}

/**
 * The phase state machine, one bar at a time. `step(s, i, ctx)` takes the state after
 * bar i − 1 and returns the state after bar i; phases go out through ctx.set (which can
 * reach back to earlier bars).
 */
function phaseMachine(bars: OhlcBar[], params: PhaseParams) {
  const a = atr(bars)
  const minBars = Math.max(2, Math.round(params.consMinBars))
  const within = Math.max(1, Math.round(params.dispWithin))
  const body = (b: OhlcBar) => b.close - b.open

  /** Tight range made of the last `minBars` bars ending at i, not before `notBefore`. */
  const tightWindow = (i: number, notBefore: number): PhaseBox | null => {
    const from = i - minBars + 1
    if (from < notBefore || from < 0) return null
    let high = -Infinity
    let low = Infinity
    for (let k = from; k <= i; k++) {
      high = Math.max(high, bars[k].high)
      low = Math.min(low, bars[k].low)
    }
    if (high - low > params.consMaxAtr * a[i]) return null
    return { from, to: i, high, low, eq: (high + low) / 2 }
  }

  const startCons = (box: PhaseBox, ctx: StepContext): State => {
    ctx.onBox(box)
    ctx.set(box.from, box.to, 'consolidation', 0)
    return { kind: 'cons', box }
  }

  /** Displacement in `dir` within `within` bars from i (hindsight up to ctx.limit); -1 = none. */
  const displacement = (i: number, dir: 1 | -1, limit: number) => {
    for (let k = i; k < Math.min(limit, i + within); k++) {
      if (body(bars[k]) * dir >= params.dispMinAtr * a[k]) return k
    }
    return -1
  }

  const startLeg = (
    dir: 1 | -1,
    origin: number,
    start: number,
    i: number
  ): Leg => {
    let extremeIdx = start
    for (let k = start; k <= i; k++) {
      const v = dir === 1 ? bars[k].high : bars[k].low
      const best = dir === 1 ? bars[extremeIdx].high : bars[extremeIdx].low
      if ((v - best) * dir > 0) extremeIdx = k
    }
    const extreme = dir === 1 ? bars[extremeIdx].high : bars[extremeIdx].low
    return { dir, origin, start, extreme, extremeIdx }
  }

  const step = (s: State, i: number, ctx: StepContext): State => {
    const b = bars[i]
    const set = ctx.set

    if (s.kind === 'seek') {
      // Everything starts with consolidation: wait for the first tight range
      const box = tightWindow(i, 0)
      return box ? startCons(box, ctx) : s
    }

    if (s.kind === 'cons') {
      const box = s.box
      const dir: 0 | 1 | -1 =
        b.close > box.high ? 1 : b.close < box.low ? -1 : 0
      if (dir !== 0 && displacement(i, dir, ctx.limit) >= 0) {
        box.to = i - 1
        const leg = startLeg(dir, dir === 1 ? box.high : box.low, i, i)
        set(i, i, 'expansion', dir)
        return { kind: 'exp', leg }
      }
      // Inside, or a fake breakout: the range grows to include the bar
      box.high = Math.max(box.high, b.high)
      box.low = Math.min(box.low, b.low)
      box.eq = (box.high + box.low) / 2
      box.to = i
      set(i, i, 'consolidation', 0)
      return s
    }

    const leg: Leg = s.leg
    const d: 1 | -1 = leg.dir
    const hi = d === 1 ? b.high : b.low // price in the leg's direction
    const lo = d === 1 ? b.low : b.high // price against the leg

    // Closed past the leg's origin: reversal, then a leg the other way
    if ((b.close - leg.origin) * d < 0) {
      set(leg.extremeIdx, i, 'reversal', d)
      return {
        kind: 'exp',
        leg: {
          dir: -d as 1 | -1,
          origin: leg.extreme,
          start: i + 1,
          extreme: lo,
          extremeIdx: i,
        },
      }
    }

    if (s.kind === 'exp') {
      if ((hi - leg.extreme) * d > 0) {
        leg.extreme = hi
        leg.extremeIdx = i
      }
      set(i, i, 'expansion', d)
      // Pullback confirmed: a close past the far side of the extreme bar
      const ext = bars[leg.extremeIdx]
      const farSide = d === 1 ? ext.low : ext.high
      if (i > leg.extremeIdx && (b.close - farSide) * d < 0) {
        let pullIdx = leg.extremeIdx + 1
        for (let k = pullIdx; k <= i; k++) {
          const v = d === 1 ? bars[k].low : bars[k].high
          const best = d === 1 ? bars[pullIdx].low : bars[pullIdx].high
          if ((v - best) * d < 0) pullIdx = k
        }
        const pull = d === 1 ? bars[pullIdx].low : bars[pullIdx].high
        set(leg.extremeIdx + 1, i, 'retracement', d)
        s = { kind: 'ret', leg, pull, pullIdx }
      }
    } else {
      // Retracement
      if ((b.close - leg.extreme) * d > 0) {
        // Back past the old extreme: a new expansion leg in the same direction
        const next = startLeg(d, s.pull, s.pullIdx + 1, i)
        set(s.pullIdx + 1, i, 'expansion', d)
        return { kind: 'exp', leg: next }
      }
      if ((lo - s.pull) * d < 0) {
        s.pull = lo
        s.pullIdx = i
      }
      set(i, i, 'retracement', d)
    }

    // A tight range after the leg's extreme starts a new consolidation
    const box = tightWindow(i, s.leg.extremeIdx + 1)
    return box ? startCons(box, ctx) : s
  }

  return { step, within }
}

export function detectPhases(
  bars: OhlcBar[],
  params: PhaseParams = DEFAULT_PHASE_PARAMS
): PhaseResult {
  const n = bars.length
  const out: PhaseBar[] = Array.from({ length: n }, () => ({
    phase: 'consolidation' as Phase,
    dir: 0 as PhaseDir,
  }))
  const boxes: PhaseBox[] = []
  if (!n) return { bars: out, boxes }

  const { step } = phaseMachine(bars, params)
  const ctx: StepContext = {
    limit: n,
    set: (from, to, phase, dir) => {
      for (let k = Math.max(0, from); k <= to; k++) out[k] = { phase, dir }
    },
    onBox: (box) => boxes.push(box),
  }
  let s: State = { kind: 'seek' }
  for (let i = 0; i < n; i++) s = step(s, i, ctx)
  return { bars: out, boxes }
}

/**
 * The phase of each bar as it was known when that bar closed: the same rules as
 * detectPhases, run on the bars up to and including it only (no later bar can change
 * it). The newest bar's value equals detectPhases'.
 */
export function knownPhases(
  bars: OhlcBar[],
  params: PhaseParams = DEFAULT_PHASE_PARAMS
): PhaseBar[] {
  const n = bars.length
  if (!n) return []
  const { step, within } = phaseMachine(bars, params)
  const noop = () => {}
  // State after each bar in the full run. A bar's step only looks `within` − 1 bars
  // ahead, so the state after bar j is the same in any run that sees bar j + within − 1.
  const snaps: State[] = []
  const full: StepContext = { limit: n, set: noop, onBox: noop }
  let s: State = { kind: 'seek' }
  for (let i = 0; i < n; i++) {
    s = step(s, i, full)
    snaps.push(cloneState(s))
  }

  const out: PhaseBar[] = []
  for (let i = 0; i < n; i++) {
    // Replay from the last bar whose state is already final, and bar i itself
    const j = Math.min(i - 1, i - within + 1)
    let label: PhaseBar = { phase: 'consolidation', dir: 0 }
    const ctx: StepContext = {
      limit: i + 1,
      set: (from, to, phase, dir) => {
        if (from <= i && i <= to) label = { phase, dir }
      },
      onBox: noop,
    }
    let st: State = j >= 0 ? cloneState(snaps[j]) : { kind: 'seek' }
    for (let k = Math.max(0, j + 1); k <= i; k++) st = step(st, k, ctx)
    out.push(label)
  }
  return out
}

/** Consecutive bars with the same phase and direction, for drawing. */
export function phaseSegments(bars: PhaseBar[]) {
  const segs: { from: number; to: number; bar: PhaseBar }[] = []
  bars.forEach((p, i) => {
    const last = segs[segs.length - 1]
    if (last && last.bar.phase === p.phase && last.bar.dir === p.dir)
      last.to = i
    else segs.push({ from: i, to: i, bar: p })
  })
  return segs
}
