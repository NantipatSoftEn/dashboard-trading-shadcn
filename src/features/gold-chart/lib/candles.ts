/**
 * Gold candles for /gold-chart: per-bar metrics, candle pattern tags, market sessions,
 * display times, summary stats and CSV. Pure functions, no React.
 */
import { isMarketOpen, MARKETS } from '@/features/market-hours/lib/markets'
import { type Phase, type PhaseBar } from './phases'
import { type Setup } from './setups'

export const TIMEFRAMES = ['M15', 'H1', 'H4', 'D1', 'W1', 'MN1'] as const
export type Timeframe = (typeof TIMEFRAMES)[number]
export const DEFAULT_TIMEFRAME: Timeframe = 'H4'

/** Bars shorter than a day are shown in Thai time; D1/W1/MN1 by the broker's date. */
export const isIntraday = (tf: Timeframe) =>
  tf === 'M15' || tf === 'H1' || tf === 'H4'

/** One bar as stored in trading.candles (times in epoch seconds). */
export type Candle = {
  /** Bar open, UTC */
  utc: number
  /** Bar open on the broker clock, read as if it were UTC (what MT5 shows) */
  server: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  /** Spread in points */
  spread: number
}

/** Row of trading.candle_series(): [utc, server, o, h, l, c, tick_volume, spread] */
export type CandleTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]

export function fromTuple(t: CandleTuple): Candle {
  return {
    utc: Number(t[0]),
    server: Number(t[1]),
    open: Number(t[2]),
    high: Number(t[3]),
    low: Number(t[4]),
    close: Number(t[5]),
    volume: Number(t[6]),
    spread: Number(t[7]),
  }
}

// --------------------------------------------------------------------------
// Patterns
// --------------------------------------------------------------------------

/** Rules agreed for the pattern tags. Change the numbers here to tune them. */
export const PATTERN_RULES = {
  /** Doji: body at most this share of the range */
  dojiBodyMax: 0.1,
  /** Pin bar: one wick at least this share of the range */
  pinWickMin: 2 / 3,
}

export const PATTERNS = [
  'doji',
  'bullPin',
  'bearPin',
  'inside',
  'outside',
  'bullEngulf',
  'bearEngulf',
] as const
export type Pattern = (typeof PATTERNS)[number]

export const PATTERN_INFO: Record<
  Pattern,
  {
    label: string
    short: string
    tone: 'up' | 'down' | 'neutral'
    rule: string
  }
> = {
  doji: {
    label: 'Doji',
    short: 'Doji',
    tone: 'neutral',
    rule: 'ตัวแท่ง (body) ไม่เกิน 10% ของความยาวแท่ง (High − Low)',
  },
  bullPin: {
    label: 'Bullish pin bar',
    short: 'Pin ▲',
    tone: 'up',
    rule: 'ไส้ล่างยาวอย่างน้อย 2/3 ของแท่ง ตัวแท่งอยู่ในส่วนบน 1/3',
  },
  bearPin: {
    label: 'Bearish pin bar',
    short: 'Pin ▼',
    tone: 'down',
    rule: 'ไส้บนยาวอย่างน้อย 2/3 ของแท่ง ตัวแท่งอยู่ในส่วนล่าง 1/3',
  },
  inside: {
    label: 'Inside bar',
    short: 'Inside',
    tone: 'neutral',
    rule: 'High ต่ำกว่า และ Low สูงกว่าแท่งก่อนหน้า',
  },
  outside: {
    label: 'Outside bar',
    short: 'Outside',
    tone: 'neutral',
    rule: 'High สูงกว่า และ Low ต่ำกว่าแท่งก่อนหน้า',
  },
  bullEngulf: {
    label: 'Bullish engulfing',
    short: 'Engulf ▲',
    tone: 'up',
    rule: 'แท่งเขียวหลังแท่งแดง ตัวแท่งกลืนตัวแท่งก่อนหน้าทั้งหมด',
  },
  bearEngulf: {
    label: 'Bearish engulfing',
    short: 'Engulf ▼',
    tone: 'down',
    rule: 'แท่งแดงหลังแท่งเขียว ตัวแท่งกลืนตัวแท่งก่อนหน้าทั้งหมด',
  },
}

export function candlePatterns(c: Candle, prev: Candle | undefined): Pattern[] {
  const out: Pattern[] = []
  const range = c.high - c.low
  const body = Math.abs(c.close - c.open)
  if (range > 0) {
    if (body <= PATTERN_RULES.dojiBodyMax * range) out.push('doji')
    const upper = c.high - Math.max(c.open, c.close)
    const lower = Math.min(c.open, c.close) - c.low
    // A wick of 2/3 leaves the body inside the other 1/3 by itself
    if (lower >= PATTERN_RULES.pinWickMin * range) out.push('bullPin')
    if (upper >= PATTERN_RULES.pinWickMin * range) out.push('bearPin')
  }
  if (prev) {
    if (c.high < prev.high && c.low > prev.low) out.push('inside')
    if (c.high > prev.high && c.low < prev.low) out.push('outside')
    const prevBody = Math.abs(prev.close - prev.open)
    if (
      prev.close < prev.open &&
      c.close > c.open &&
      c.open <= prev.close &&
      c.close >= prev.open &&
      body > prevBody
    )
      out.push('bullEngulf')
    if (
      prev.close > prev.open &&
      c.close < c.open &&
      c.open >= prev.close &&
      c.close <= prev.open &&
      body > prevBody
    )
      out.push('bearEngulf')
  }
  return out
}

// --------------------------------------------------------------------------
// Sessions (same markets as the market hours page)
// --------------------------------------------------------------------------

export const SESSIONS = ['asia', 'london', 'ny'] as const
export type Session = (typeof SESSIONS)[number]

export const SESSION_INFO: Record<
  Session,
  { label: string; markets: string[]; color: string }
> = {
  asia: {
    label: 'เอเชีย',
    markets: ['australia', 'japan', 'china'],
    color: '#2fa784',
  },
  london: {
    label: 'ลอนดอน',
    markets: ['european', 'london'],
    color: '#e0605e',
  },
  ny: { label: 'NY', markets: ['comex', 'usa'], color: '#3b82f6' },
}

/** Sessions with at least one market open when the bar opens. */
export function barSessions(utcSeconds: number): Session[] {
  const t = new Date(utcSeconds * 1000)
  return SESSIONS.filter((s) =>
    MARKETS.some(
      (m) => SESSION_INFO[s].markets.includes(m.id) && isMarketOpen(m, t)
    )
  )
}

// --------------------------------------------------------------------------
// Rows
// --------------------------------------------------------------------------

export type TimeMode = 'thai' | 'server'
const THAI_OFFSET = 7 * 3600

export type CandleRow = Candle & {
  index: number
  /** Time used on the chart and in labels: wall clock read as UTC, epoch seconds */
  display: number
  /** All in points */
  range: number
  body: number
  upperWick: number
  lowerWick: number
  /** Close vs previous close, % (null for the first bar) */
  changePct: number | null
  direction: 'up' | 'down' | 'flat'
  sessions: Session[]
  patterns: Pattern[]
  /** Price delivery phase (null when phases were not computed) */
  phase: PhaseBar | null
  /** High past +3 SD (1), low past -3 SD (-1), neither (0), not computed (null) */
  sdExtreme: -1 | 0 | 1 | null
}

export function displayTime(c: Candle, tf: Timeframe, mode: TimeMode) {
  if (mode === 'server' || !isIntraday(tf)) return c.server
  return c.utc + THAI_OFFSET
}

export function buildRows(
  candles: Candle[],
  tf: Timeframe,
  point: number,
  mode: TimeMode,
  /** From detectPhases(), same order as candles */
  phases?: PhaseBar[],
  /** From sdExtremes(), same order as candles */
  extremes?: (-1 | 0 | 1)[]
): CandleRow[] {
  const intraday = isIntraday(tf)
  const pts = (v: number) => v / point
  return candles.map((c, i) => {
    const prev = candles[i - 1]
    return {
      ...c,
      index: i,
      display: displayTime(c, tf, mode),
      range: pts(c.high - c.low),
      body: pts(Math.abs(c.close - c.open)),
      upperWick: pts(c.high - Math.max(c.open, c.close)),
      lowerWick: pts(Math.min(c.open, c.close) - c.low),
      changePct: prev ? ((c.close - prev.close) / prev.close) * 100 : null,
      direction: c.close > c.open ? 'up' : c.close < c.open ? 'down' : 'flat',
      sessions: intraday ? barSessions(c.utc) : [],
      patterns: candlePatterns(c, prev),
      phase: phases?.[i] ?? null,
      sdExtreme: extremes?.[i] ?? null,
    }
  })
}

/** Index of the last bar that opened at or before `utcSeconds` (-1 if none). */
export function barIndexAt(candles: Candle[], utcSeconds: number) {
  let lo = 0
  let hi = candles.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (candles[mid].utc <= utcSeconds) {
      found = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return found
}

// --------------------------------------------------------------------------
// Filters and summary
// --------------------------------------------------------------------------

export type Direction = 'up' | 'down'

export type CandleFilters = {
  /** YYYY-MM-DD in the shown time, inclusive */
  from?: string
  to?: string
  sessions: Session[]
  patterns: Pattern[]
  directions: Direction[]
  /** Price delivery phases (any of them) */
  phases?: Phase[]
  /** Bars past +3 SD (1) and/or -3 SD (-1) */
  sdExtremes?: (-1 | 1)[]
  /** Only bars with these indexes (chart's visible range) */
  indexRange?: [number, number]
}

/** "YYYY-MM-DD" of a display time. */
export const dayKey = (display: number) =>
  new Date(display * 1000).toISOString().slice(0, 10)

export function filterRows(rows: CandleRow[], f: CandleFilters) {
  return rows.filter((r) => {
    if (
      f.indexRange &&
      (r.index < f.indexRange[0] || r.index > f.indexRange[1])
    )
      return false
    if (f.from || f.to) {
      const day = dayKey(r.display)
      if (f.from && day < f.from) return false
      if (f.to && day > f.to) return false
    }
    if (f.directions.length && !f.directions.includes(r.direction as Direction))
      return false
    if (f.sessions.length && !f.sessions.some((s) => r.sessions.includes(s)))
      return false
    if (f.patterns.length && !f.patterns.some((p) => r.patterns.includes(p)))
      return false
    if (f.phases?.length && !(r.phase && f.phases.includes(r.phase.phase)))
      return false
    if (f.sdExtremes?.length && !f.sdExtremes.includes(r.sdExtreme as -1 | 1))
      return false
    return true
  })
}

export type CandleSummary = {
  count: number
  upPct: number | null
  avgRange: number | null
  avgBody: number | null
  avgUpperWick: number | null
  avgLowerWick: number | null
  avgChangePct: number | null
}

const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null

export function summarize(rows: CandleRow[]): CandleSummary {
  return {
    count: rows.length,
    upPct: rows.length
      ? (rows.filter((r) => r.direction === 'up').length / rows.length) * 100
      : null,
    avgRange: avg(rows.map((r) => r.range)),
    avgBody: avg(rows.map((r) => r.body)),
    avgUpperWick: avg(rows.map((r) => r.upperWick)),
    avgLowerWick: avg(rows.map((r) => r.lowerWick)),
    avgChangePct: avg(
      rows.flatMap((r) => (r.changePct === null ? [] : [r.changePct]))
    ),
  }
}

// --------------------------------------------------------------------------
// Labels and CSV
// --------------------------------------------------------------------------

const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
]
const pad = (n: number) => String(n).padStart(2, '0')

/** Short Thai weekday by getUTCDay() (0 = Sunday). */
export const WEEKDAY_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] as const

/** Weekday of a D1 bar's broker date (0 = Sunday). */
export const barWeekday = (display: number) =>
  new Date(display * 1000).getUTCDay()

/** Crosshair time label: D1 gets its weekday, e.g. "พ. 10 ธ.ค. 2026". */
export function chartTimeLabel(display: number, tf: Timeframe) {
  if (tf === 'D1')
    return `${WEEKDAY_SHORT[barWeekday(display)]}. ${formatBarTime(display, tf, 'thai')}`
  return formatBarTime(display, tf, isIntraday(tf) ? 'server' : 'thai')
}

/** "10 ธ.ค. 2026 14:00", "10 ธ.ค. 2026" (D1/W1) or "ธ.ค. 2026" (MN1). */
export function formatBarTime(display: number, tf: Timeframe, mode: TimeMode) {
  const d = new Date(display * 1000)
  const date = `${d.getUTCDate()} ${THAI_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
  if (tf === 'MN1')
    return `${THAI_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
  if (!isIntraday(tf) && mode === 'thai') return date
  return `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

/** "expansion_up", "retracement_down", "consolidation" or "" */
export function phaseLabel(p: PhaseBar | null) {
  if (!p) return ''
  if (p.dir === 0) return p.phase
  return `${p.phase}_${p.dir > 0 ? 'up' : 'down'}`
}

/** "2026-12-10 14:00" for CSV. */
function isoBarTime(display: number) {
  return new Date(display * 1000).toISOString().slice(0, 16).replace('T', ' ')
}

/** "buy_tp_1650", "sell_sl_-320", "buy_open_85" or "" */
export function setupLabel(s: Setup | undefined) {
  if (!s) return ''
  return `${s.side}_${s.outcome}_${s.points.toFixed(0)}`
}

export function toCsv(
  rows: CandleRow[],
  digits: number,
  mode: TimeMode,
  /** 8-rule setups by entry bar; adds a setup column */
  setupAt?: Map<number, Setup>
) {
  const head = [
    mode === 'thai' ? 'time_thai' : 'time_server',
    'time_utc',
    'open',
    'high',
    'low',
    'close',
    'tick_volume',
    'spread',
    'range_pts',
    'body_pts',
    'upper_wick_pts',
    'lower_wick_pts',
    'change_pct',
    'direction',
    'sessions',
    'patterns',
    'phase',
    'sd_extreme',
    ...(setupAt ? ['setup_8'] : []),
  ]
  const lines = rows.map((r) =>
    [
      isoBarTime(r.display),
      isoBarTime(r.utc),
      r.open.toFixed(digits),
      r.high.toFixed(digits),
      r.low.toFixed(digits),
      r.close.toFixed(digits),
      r.volume,
      r.spread,
      r.range.toFixed(1),
      r.body.toFixed(1),
      r.upperWick.toFixed(1),
      r.lowerWick.toFixed(1),
      r.changePct === null ? '' : r.changePct.toFixed(4),
      r.direction,
      r.sessions.join('|'),
      r.patterns.join('|'),
      phaseLabel(r.phase),
      r.sdExtreme === 1 ? '+3' : r.sdExtreme === -1 ? '-3' : '',
      ...(setupAt ? [setupLabel(setupAt.get(r.index))] : []),
    ].join(',')
  )
  return [head.join(','), ...lines].join('\n')
}
