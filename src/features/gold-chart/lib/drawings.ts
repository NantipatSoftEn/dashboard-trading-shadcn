/**
 * Lines drawn by hand on /gold-chart: horizontal line, trendline and Fibonacci
 * retracement. Points are anchored by UTC time and price so the same drawing
 * lands on the same prices on every timeframe. Pure functions, no React.
 */
import { type Timeframe } from './candles'

export const DRAWING_KINDS = ['hline', 'trend', 'fib'] as const
export type DrawingKind = (typeof DRAWING_KINDS)[number]
export type DrawingTool = 'cursor' | DrawingKind

/** Colour keys from the textbook's iron rules: bigger timeframe, stronger colour */
export const DRAWING_COLORS = ['mn', 'w1', 'd1', 'h4', 'other'] as const
export type DrawingColor = (typeof DRAWING_COLORS)[number]

export const DRAWING_COLOR_LABEL: Record<DrawingColor, string> = {
  mn: 'Month',
  w1: 'Week',
  d1: 'D1',
  h4: 'H4',
  other: 'อื่น ๆ',
}

export function drawingColorHex(c: DrawingColor, dark: boolean) {
  switch (c) {
    case 'mn':
      return dark ? '#ffffff' : '#18181b'
    case 'w1':
      return '#ef4444'
    case 'd1':
      return '#eab308'
    case 'h4':
      return '#22c55e'
    default:
      return '#3b82f6'
  }
}

/** New lines take the colour of the timeframe they are drawn on */
export function defaultDrawingColor(tf: Timeframe): DrawingColor {
  if (tf === 'MN1') return 'mn'
  if (tf === 'W1') return 'w1'
  if (tf === 'D1') return 'd1'
  if (tf === 'H4') return 'h4'
  return 'other'
}

export type DrawingPoint = {
  /** Epoch seconds, UTC */
  t: number
  p: number
}

export type Drawing = {
  id: string
  symbol: string
  kind: DrawingKind
  /** 1 point for hline, 2 for trend and fib */
  points: DrawingPoint[]
  color: DrawingColor
  /** Trendline only: carry the line past its second point to the right edge */
  extendRight: boolean
}

// --------------------------------------------------------------------------
// Fibonacci
// --------------------------------------------------------------------------

/** Retracement levels with TradingView's colours */
export const FIB_LEVELS: { level: number; color: string }[] = [
  { level: 0, color: '#787b86' },
  { level: 0.236, color: '#f23645' },
  { level: 0.382, color: '#ff9800' },
  { level: 0.5, color: '#4caf50' },
  { level: 0.618, color: '#089981' },
  { level: 0.786, color: '#00bcd4' },
  { level: 1, color: '#787b86' },
]

/**
 * Price of a retracement level. Like TradingView, the first point is level 1
 * and the second (where the move ended) is level 0.
 */
export function fibPrice(first: number, second: number, level: number) {
  return second + (first - second) * level
}

// --------------------------------------------------------------------------
// Time <-> bar position
// --------------------------------------------------------------------------

/** Nominal bar length, used past either end of the data */
const TF_SECONDS: Record<Timeframe, number> = {
  M15: 900,
  H1: 3600,
  H4: 14400,
  D1: 86400,
  W1: 604800,
  MN1: 2629800,
}

/** Length a bar covers: its nominal length, cut short by a gap (weekend) */
function barSpan(utcs: number[], i: number, nominal: number) {
  return i + 1 < utcs.length
    ? Math.min(nominal, utcs[i + 1] - utcs[i])
    : nominal
}

/**
 * Logical (fractional bar index) position of a time on this timeframe. A time
 * inside a bar falls part way through it; past the data the nominal bar length
 * is used. `utcs` are the bars' open times, oldest first.
 */
export function logicalOfTime(utcs: number[], tf: Timeframe, t: number) {
  const n = utcs.length
  const nominal = TF_SECONDS[tf]
  if (!n) return 0
  if (t < utcs[0]) return (t - utcs[0]) / nominal
  if (t >= utcs[n - 1]) return n - 1 + (t - utcs[n - 1]) / nominal
  let lo = 0
  let hi = n - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (utcs[mid] <= t) lo = mid
    else hi = mid - 1
  }
  const span = barSpan(utcs, lo, nominal)
  return lo + Math.min(0.999, (t - utcs[lo]) / span)
}

/** Inverse of logicalOfTime */
export function timeOfLogical(utcs: number[], tf: Timeframe, l: number) {
  const n = utcs.length
  const nominal = TF_SECONDS[tf]
  if (!n) return 0
  if (l < 0) return Math.round(utcs[0] + l * nominal)
  if (l >= n - 1) return Math.round(utcs[n - 1] + (l - (n - 1)) * nominal)
  const i = Math.floor(l)
  return Math.round(utcs[i] + (l - i) * barSpan(utcs, i, nominal))
}

// --------------------------------------------------------------------------
// Magnet
// --------------------------------------------------------------------------

type Ohlc = { open: number; high: number; low: number; close: number }

/**
 * The bar's open/high/low/close nearest to the pointer, if it is within
 * `maxPx` pixels; otherwise null (the pointer's own price is used).
 */
export function magnetPrice(
  bar: Ohlc,
  y: number,
  yOf: (price: number) => number | null,
  maxPx: number
): number | null {
  let best: number | null = null
  let bestDist = maxPx
  for (const p of [bar.open, bar.high, bar.low, bar.close]) {
    const py = yOf(p)
    if (py === null) continue
    const d = Math.abs(py - y)
    if (d <= bestDist) {
      bestDist = d
      best = p
    }
  }
  return best
}

// --------------------------------------------------------------------------
// Geometry and hit testing (pixels)
// --------------------------------------------------------------------------

export type Px = { x: number; y: number }

/** Distance from p to the segment a-b; with `ray`, past b without end */
export function distToSegment(p: Px, a: Px, b: Px, ray = false) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  let u = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
  u = ray ? Math.max(0, u) : Math.max(0, Math.min(1, u))
  return Math.hypot(p.x - (a.x + u * dx), p.y - (a.y + u * dy))
}

/** Where a trendline extended past b meets the right edge x = width */
export function extendToRight(a: Px, b: Px, width: number): Px {
  if (b.x <= a.x) return b
  const k = (b.y - a.y) / (b.x - a.x)
  return { x: width, y: b.y + k * (width - b.x) }
}

/** A drawing in pixels, as the chart shows it now */
export type DrawingGeometry = {
  kind: DrawingKind
  /** The anchor points (handles) */
  pts: Px[]
  extendRight: boolean
  /** Fib: y of each level, same order as FIB_LEVELS */
  levels?: number[]
}

export type Hit = 'body' | 0 | 1

/** What part of a drawing the pointer is on, if any */
export function hitTest(
  g: DrawingGeometry,
  p: Px,
  width: number,
  tol: number,
  withHandles: boolean
): Hit | null {
  if (withHandles && g.kind !== 'hline') {
    for (let i = 0; i < g.pts.length; i++) {
      if (Math.hypot(p.x - g.pts[i].x, p.y - g.pts[i].y) <= tol * 1.6)
        return i as 0 | 1
    }
  }
  if (g.kind === 'hline') {
    return Math.abs(p.y - g.pts[0].y) <= tol ? 'body' : null
  }
  const [a, b] = g.pts
  if (g.kind === 'trend') {
    const end = g.extendRight ? extendToRight(a, b, width) : b
    return distToSegment(p, a, end) <= tol ? 'body' : null
  }
  // fib: on any level line within its span, or on the dashed diagonal
  const left = Math.min(a.x, b.x)
  const right = Math.max(a.x, b.x)
  if (p.x >= left - tol && p.x <= right + tol) {
    for (const y of g.levels ?? []) if (Math.abs(p.y - y) <= tol) return 'body'
  }
  return distToSegment(p, a, b) <= tol ? 'body' : null
}
