/**
 * "Run then reverse" statistics for D1 bars (agreed 2026-12-11):
 * - A run is one bar whose High − Low reaches a threshold (in points).
 * - The reversal is measured from that bar's own extreme against its colour: a green
 *   (or flat) bar from its High down, a red bar from its Low up. It counts the bar's own
 *   close and the next `lookahead` bars; a later bar that extends the run does not move
 *   the extreme.
 * - The reversal needed is either a fixed number of points or a share of the bar's own
 *   range (50% = "half").
 * - Consecutive bars that qualify are each counted.
 * Pure functions, no React.
 */
import { type Candle } from './candles'

export type ReversalUnit = 'points' | 'pct'

export type RunRule = {
  id: string
  /** Bar range High − Low at least this, in points */
  minRun: number
  /** Reversal needed: points, or % of the bar's own range */
  reversal: number
  unit: ReversalUnit
}

export const DEFAULT_RUN_RULES: RunRule[] = [
  { id: 'r10000-5000', minRun: 10000, reversal: 5000, unit: 'points' },
  { id: 'r10000-3000', minRun: 10000, reversal: 3000, unit: 'points' },
  { id: 'r2500-50', minRun: 2500, reversal: 50, unit: 'pct' },
  { id: 'r5000-50', minRun: 5000, reversal: 50, unit: 'pct' },
]

/** Bars after the run bar to look at; 0 = the run bar's own close only */
export const DEFAULT_LOOKAHEAD = 1
export const MAX_LOOKAHEAD = 60

export type RunBar = {
  /** Index in the candles array */
  index: number
  /** Close ≥ Open: measured from the High down; otherwise from the Low up */
  up: boolean
  /** High − Low, points */
  run: number
  /** Furthest move back from the extreme within the window, points */
  reversal: number
  /** Points the rule needed */
  needed: number
  reversed: boolean
  /** Not reversed yet and fewer than `lookahead` bars after it exist */
  pending: boolean
}

export type SideStats = { reached: number; reversed: number; pending: number }

export type RuleResult = SideStats & {
  /** reversed ÷ (reached − pending), null when nothing finished */
  pct: number | null
  up: SideStats
  down: SideStats
  bars: RunBar[]
}

/** How far price came back from bar i's extreme, in price units, and whether the window is complete. */
export function reversalFrom(candles: Candle[], i: number, lookahead: number) {
  const c = candles[i]
  const up = c.close >= c.open
  const last = Math.min(candles.length - 1, i + lookahead)
  let back = up ? c.high - c.close : c.close - c.low
  for (let j = i + 1; j <= last; j++) {
    const n = candles[j]
    back = Math.max(back, up ? c.high - n.low : n.high - c.low)
  }
  return { up, back, complete: i + lookahead <= candles.length - 1 }
}

export function ruleLabel(r: RunRule) {
  const n = (v: number) => v.toLocaleString('en-US')
  return `วิ่ง ≥${n(r.minRun)} กลับ ≥${r.unit === 'pct' ? `${r.reversal}%` : n(r.reversal)}`
}

/**
 * Bars that reach the rule's run and whether each reversed.
 * `from`/`to` limit the run bars by broker time (Candle.server), inclusive; `keep`
 * drops run bars by index (the reversal still looks at every bar after them).
 */
export function runStats(
  candles: Candle[],
  point: number,
  rule: RunRule,
  lookahead: number,
  from?: number,
  to?: number,
  keep?: (index: number) => boolean
): RuleResult {
  const bars: RunBar[] = []
  const up: SideStats = { reached: 0, reversed: 0, pending: 0 }
  const down: SideStats = { reached: 0, reversed: 0, pending: 0 }
  // Tolerance for float noise, e.g. 100.00 − 0.00 read as 9999.999…
  const eps = 1e-6
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    if (from !== undefined && c.server < from) continue
    if (to !== undefined && c.server > to) continue
    if (keep && !keep(i)) continue
    const run = (c.high - c.low) / point
    if (run + eps < rule.minRun) continue
    const r = reversalFrom(candles, i, lookahead)
    const reversal = r.back / point
    const needed =
      rule.unit === 'pct' ? (run * rule.reversal) / 100 : rule.reversal
    const reversed = reversal + eps >= needed
    const pending = !reversed && !r.complete
    bars.push({ index: i, up: r.up, run, reversal, needed, reversed, pending })
    const side = r.up ? up : down
    side.reached++
    if (reversed) side.reversed++
    if (pending) side.pending++
  }
  const reached = up.reached + down.reached
  const reversed = up.reversed + down.reversed
  const pending = up.pending + down.pending
  const done = reached - pending
  return {
    reached,
    reversed,
    pending,
    pct: done > 0 ? (reversed / done) * 100 : null,
    up,
    down,
    bars,
  }
}

export const RUN_RANGES = ['all', '10y', '5y', '1y', 'chart'] as const
export type RunRange = (typeof RUN_RANGES)[number]

const YEAR = 365.25 * 86400

/** Broker-time bounds of a range ending at the newest bar; undefined = open end. */
export function rangeBounds(
  range: Exclude<RunRange, 'chart'>,
  lastServer: number
): [number | undefined, number | undefined] {
  if (range === 'all') return [undefined, undefined]
  const years = range === '10y' ? 10 : range === '5y' ? 5 : 1
  return [lastServer - years * YEAR, undefined]
}
