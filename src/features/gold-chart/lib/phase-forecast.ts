/**
 * "What phase comes next" odds for /gold-chart (agreed with Army 2026-12-16).
 *
 * The bars' price delivery phases (lib/phases.ts) are cut into segments: runs of bars
 * with the same phase and direction. For the segment a bar is in, the odds are how
 * often a segment of the same kind was followed by each other kind, counted only from
 * segments that had already ended by that bar (so a forecast never uses later data).
 *
 * Reasons split those odds by one condition at a time:
 *   - length: segments that lasted at least as many bars as this one has so far
 *   - higher: the next-higher TF's trend was with / against / flat, as now
 *   - depth:  (retracements) segments that pulled back at least as deep as this one
 *
 * Pure functions, no React.
 */
import { type Timeframe } from './candles'
import {
  DEFAULT_PHASE_PARAMS,
  detectPhases,
  knownPhases,
  type OhlcBar,
  type PhaseBar,
  type PhaseParams,
} from './phases'
import { TF_SECONDS } from './projection'
import { type PhaseFilter, phaseKey, type PhaseMode } from './stats-scope'

export type PhaseKey = Exclude<PhaseFilter, 'all'>

export const FORECAST_TFS = ['M15', 'H1', 'H4', 'D1', 'W1'] as const
export type ForecastTf = (typeof FORECAST_TFS)[number]
export const isForecastTf = (tf: Timeframe): tf is ForecastTf =>
  (FORECAST_TFS as readonly string[]).includes(tf)

/** The TF whose trend the "higher" reason looks at. */
export const HIGHER_TF: Record<ForecastTf, Timeframe> = {
  M15: 'H1',
  H1: 'H4',
  H4: 'D1',
  D1: 'W1',
  W1: 'MN1',
}

/** Fewer past cases than this and a reason is marked "ข้อมูลน้อย". */
export const MIN_SAMPLE = 20
/** The backtest learns from the first part of the segments and tests on the rest. */
export const TRAIN_SHARE = 0.7

export type ForecastBar = OhlcBar & { server: number }

/** Trend a phase leaves price in: +1 up, -1 down, 0 none. A reversal turns it. */
export function trendDir(key: PhaseKey): 1 | -1 | 0 {
  if (key === 'consolidation') return 0
  const up = key.endsWith('-up')
  const d = up ? 1 : -1
  return key.startsWith('reversal') ? (-d as 1 | -1) : d
}

export type Align = 'with' | 'against' | 'flat'
export const ALIGN_LABEL: Record<Align, string> = {
  with: 'ไปทางเดียวกัน',
  against: 'สวนทาง',
  flat: 'ไม่มีทิศ',
}

export type Segment = {
  from: number
  to: number
  key: PhaseKey
  /** Close before the segment (or its first open) to its last close, in points */
  move: number
  /** Highest high − lowest low of the segment, in points */
  range: number
  /** Next-higher TF trend vs this segment's trend, at the segment's first bar */
  align: Align | null
  /** Retracements: deepest pullback as a share of the leg (0..1+) */
  depth: number | null
}

/** One TF's bars with phases, cut into segments. */
export type ForecastSeries = {
  bars: ForecastBar[]
  labels: PhaseBar[]
  segs: Segment[]
  /** Segment index of each bar */
  segOf: Int32Array
  point: number
}

/** Higher TF trend lookup by broker time. */
export type HigherTrend = (time: number) => 1 | -1 | 0 | null

export function phaseLabels(
  bars: OhlcBar[],
  mode: PhaseMode,
  params: PhaseParams = DEFAULT_PHASE_PARAMS
): PhaseBar[] {
  return mode === 'known'
    ? knownPhases(bars, params)
    : detectPhases(bars, params).bars
}

/**
 * Trend of a higher TF at a time. known: the phase of the last higher bar that had
 * closed by then (no lookahead). hindsight: the phase of the higher bar containing it.
 */
export function higherTrend(
  bars: ForecastBar[],
  labels: PhaseBar[],
  tf: Timeframe,
  mode: PhaseMode
): HigherTrend {
  const end = (j: number) =>
    j + 1 < bars.length ? bars[j + 1].server : bars[j].server + TF_SECONDS[tf]
  return (time) => {
    // Last bar that opened at or before `time`
    let lo = 0
    let hi = bars.length - 1
    let h = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (bars[mid].server <= time) {
        h = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    if (h < 0) return null
    if (mode === 'known' && end(h) > time) h--
    if (h < 0) return null
    return trendDir(phaseKey(labels[h]))
  }
}

function alignOf(
  segTrend: 1 | -1 | 0,
  higher: 1 | -1 | 0 | null
): Align | null {
  if (higher === null) return null
  if (higher === 0 || segTrend === 0) return 'flat'
  return higher === segTrend ? 'with' : 'against'
}

/** Deepest pullback of retracement segment `k` up to bar `upTo`, as a share of its leg. */
function retraceDepth(
  bars: ForecastBar[],
  segs: Segment[],
  k: number,
  upTo: number
): number | null {
  const seg = segs[k]
  const up = seg.key === 'retracement-up'
  const exp = up ? 'expansion-up' : 'expansion-down'
  // The leg: the latest expansion the same way, just before this retracement
  let e = k - 1
  while (e >= 0 && segs[e].key !== exp && k - e <= 3) e--
  if (e < 0 || segs[e].key !== exp) return null
  let legHi = -Infinity
  let legLo = Infinity
  for (let i = segs[e].from; i < seg.from; i++) {
    legHi = Math.max(legHi, bars[i].high)
    legLo = Math.min(legLo, bars[i].low)
  }
  const size = legHi - legLo
  if (!(size > 0)) return null
  let deep = up ? Infinity : -Infinity
  for (let i = seg.from; i <= upTo; i++)
    deep = up ? Math.min(deep, bars[i].low) : Math.max(deep, bars[i].high)
  const depth = up ? (legHi - deep) / size : (deep - legLo) / size
  return Math.max(0, depth)
}

export function buildSeries(
  bars: ForecastBar[],
  labels: PhaseBar[],
  point: number,
  tf: Timeframe,
  higher?: HigherTrend | null
): ForecastSeries {
  const segs: Segment[] = []
  const segOf = new Int32Array(bars.length)
  const dur = TF_SECONDS[tf]
  for (let i = 0; i < bars.length; i++) {
    const key = phaseKey(labels[i])
    const last = segs[segs.length - 1]
    if (last && last.key === key) last.to = i
    else
      segs.push({
        from: i,
        to: i,
        key,
        move: 0,
        range: 0,
        align: null,
        depth: null,
      })
    segOf[i] = segs.length - 1
  }
  segs.forEach((s, k) => {
    const ref = s.from > 0 ? bars[s.from - 1].close : bars[s.from].open
    let hi = -Infinity
    let lo = Infinity
    for (let i = s.from; i <= s.to; i++) {
      hi = Math.max(hi, bars[i].high)
      lo = Math.min(lo, bars[i].low)
    }
    s.move = (bars[s.to].close - ref) / point
    s.range = (hi - lo) / point
    // The segment's phase is first known when its first bar closes
    if (higher)
      s.align = alignOf(trendDir(s.key), higher(bars[s.from].server + dur))
    if (s.key.startsWith('retracement'))
      s.depth = retraceDepth(bars, segs, k, s.to)
  })
  return { bars, labels, segs, segOf, point }
}

export type Outcome = {
  key: PhaseKey
  n: number
  pct: number
  /** Medians of the segments that came next */
  bars: number
  move: number
  range: number
}

export type Odds = { n: number; outcomes: Outcome[] }

export type Reason = {
  kind: 'length' | 'higher' | 'depth'
  /** What the cases have in common, in Thai */
  label: string
  odds: Odds
}

export type Forecast = {
  index: number
  key: PhaseKey
  /** Bars of this segment up to and including `index` */
  barsSoFar: number
  /** Median length of finished segments of this kind */
  usualBars: number | null
  base: Odds
  reasons: Reason[]
  /** The segment that really came next, when it is known */
  actual: PhaseKey | null
}

export const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Odds of what followed the segments with these indexes. */
export function oddsOf(segs: Segment[], idx: number[]): Odds {
  const groups = new Map<PhaseKey, Segment[]>()
  for (const k of idx) {
    const next = segs[k + 1]
    if (!next) continue
    const g = groups.get(next.key)
    if (g) g.push(next)
    else groups.set(next.key, [next])
  }
  const n = [...groups.values()].reduce((a, g) => a + g.length, 0)
  const outcomes = [...groups.entries()]
    .map(([key, g]) => ({
      key,
      n: g.length,
      pct: n ? (g.length / n) * 100 : 0,
      bars: median(g.map((s) => s.to - s.from + 1)),
      move: median(g.map((s) => s.move)),
      range: median(g.map((s) => s.range)),
    }))
    .sort((a, b) => b.n - a.n)
  return { n, outcomes }
}

/**
 * Forecast for the segment bar `i` is in, as of bar i: only segments whose next
 * segment had started by bar i are counted.
 */
export function forecastAt(series: ForecastSeries, i: number): Forecast | null {
  const { segs, segOf, bars } = series
  if (i < 0 || i >= bars.length) return null
  const k = segOf[i]
  const cur = segs[k]
  const barsSoFar = i - cur.from + 1
  const same: number[] = []
  for (let j = 0; j < k; j++) if (segs[j].key === cur.key) same.push(j)
  const len = (j: number) => segs[j].to - segs[j].from + 1
  const reasons: Reason[] = []

  const usual = same.length ? median(same.map(len)) : null
  reasons.push({
    kind: 'length',
    label: `เฟสนี้ที่ยาวอย่างน้อย ${barsSoFar} แท่ง`,
    odds: oddsOf(
      segs,
      same.filter((j) => len(j) >= barsSoFar)
    ),
  })

  if (cur.align)
    reasons.push({
      kind: 'higher',
      label: `TF ใหญ่${ALIGN_LABEL[cur.align]}`,
      odds: oddsOf(
        segs,
        same.filter((j) => segs[j].align === cur.align)
      ),
    })

  if (cur.key.startsWith('retracement')) {
    const depth = retraceDepth(bars, segs, k, i)
    if (depth !== null)
      reasons.push({
        kind: 'depth',
        label: `ย่อลึกอย่างน้อย ${Math.round(depth * 100)}% ของขา`,
        odds: oddsOf(
          segs,
          same.filter((j) => (segs[j].depth ?? -1) >= depth)
        ),
      })
  }

  return {
    index: i,
    key: cur.key,
    barsSoFar,
    usualBars: usual,
    base: oddsOf(segs, same),
    reasons,
    actual: segs[k + 1]?.key ?? null,
  }
}

export type Backtest = {
  /** Segments tested */
  total: number
  hits: number
  /** Hit rate of the most likely next phase, % */
  accuracy: number
  /** Expected hit rate of guessing evenly among the phases seen next, % */
  random: number
  /** First bar of the test part */
  fromBar: number
}

/**
 * Learns the odds from the first TRAIN_SHARE of the segments, then checks the most
 * likely next phase against what really came next in the rest.
 */
export function backtest(series: ForecastSeries): Backtest | null {
  const { segs } = series
  const split = Math.floor(segs.length * TRAIN_SHARE)
  if (split < 2 || segs.length - split < 2) return null
  const counts = new Map<PhaseKey, Map<PhaseKey, number>>()
  for (let j = 0; j + 1 < split; j++) {
    const m = counts.get(segs[j].key) ?? new Map<PhaseKey, number>()
    m.set(segs[j + 1].key, (m.get(segs[j + 1].key) ?? 0) + 1)
    counts.set(segs[j].key, m)
  }
  let total = 0
  let hits = 0
  let random = 0
  for (let j = split; j + 1 < segs.length; j++) {
    const m = counts.get(segs[j].key)
    if (!m?.size) continue
    let best: PhaseKey | null = null
    let bestN = -1
    for (const [key, c] of m)
      if (c > bestN) {
        best = key
        bestN = c
      }
    total++
    if (best === segs[j + 1].key) hits++
    random += 1 / m.size
  }
  if (!total) return null
  return {
    total,
    hits,
    accuracy: (hits / total) * 100,
    random: (random / total) * 100,
    fromBar: segs[split].from,
  }
}
