import { describe, expect, it } from 'vitest'
import {
  barIndexAt,
  barSessions,
  buildRows,
  type Candle,
  candlePatterns,
  filterRows,
  formatBarTime,
  summarize,
  toCsv,
} from './candles'
import { type PhaseBar } from './phases'

const c = (
  open: number,
  high: number,
  low: number,
  close: number,
  utc = 0
): Candle => ({
  utc,
  server: utc + 2 * 3600,
  open,
  high,
  low,
  close,
  volume: 100,
  spread: 20,
})

describe('candle patterns', () => {
  it('finds a doji when the body is at most 10% of the range', () => {
    expect(candlePatterns(c(100, 105, 95, 101), undefined)).toContain('doji')
    expect(candlePatterns(c(100, 105, 95, 102), undefined)).not.toContain(
      'doji'
    )
  })

  it('finds pin bars by a wick of at least 2/3 of the range', () => {
    // range 9, lower wick 7 (body at the top)
    expect(candlePatterns(c(108, 109, 100, 107), undefined)).toContain(
      'bullPin'
    )
    // range 9, upper wick 7
    expect(candlePatterns(c(101, 109, 100, 102), undefined)).toContain(
      'bearPin'
    )
    expect(candlePatterns(c(100, 109, 100, 105), undefined)).not.toContain(
      'bullPin'
    )
  })

  it('finds inside and outside bars against the previous bar', () => {
    const prev = c(100, 110, 90, 105)
    expect(candlePatterns(c(100, 108, 92, 104), prev)).toContain('inside')
    expect(candlePatterns(c(100, 112, 88, 104), prev)).toContain('outside')
    expect(candlePatterns(c(100, 110, 92, 104), prev)).not.toContain('inside')
  })

  it('finds engulfing bars', () => {
    const red = c(105, 106, 99, 100)
    expect(candlePatterns(c(99, 107, 98, 106), red)).toContain('bullEngulf')
    const green = c(100, 106, 99, 105)
    expect(candlePatterns(c(106, 107, 98, 99), green)).toContain('bearEngulf')
    // Same colour does not count
    expect(candlePatterns(c(99, 107, 98, 106), green)).not.toContain(
      'bullEngulf'
    )
  })
})

describe('sessions', () => {
  it('tags bars by the markets open when they open (December)', () => {
    // 02:00 UTC Tue = 09:00 Thai: Asia only
    expect(barSessions(Date.parse('2026-12-08T02:00:00Z') / 1000)).toEqual([
      'asia',
    ])
    // 14:00 UTC = London 14:00 and New York 09:00
    expect(barSessions(Date.parse('2026-12-08T14:00:00Z') / 1000)).toEqual([
      'london',
      'ny',
    ])
    // Saturday
    expect(barSessions(Date.parse('2026-12-12T14:00:00Z') / 1000)).toEqual([])
  })
})

describe('rows, filters and output', () => {
  const t0 = Date.parse('2026-12-08T07:00:00Z') / 1000
  const candles = [
    c(2650, 2660, 2640, 2655, t0),
    c(2655, 2656, 2645, 2650, t0 + 3600),
    c(2650, 2670, 2649, 2668, t0 + 7200),
  ]

  it('measures bars in points and shows intraday bars in Thai time', () => {
    const rows = buildRows(candles, 'H1', 0.01, 'thai')
    expect(rows[0].range).toBeCloseTo(2000)
    expect(rows[0].body).toBeCloseTo(500)
    expect(rows[1].direction).toBe('down')
    expect(rows[0].changePct).toBeNull()
    expect(formatBarTime(rows[0].display, 'H1', 'thai')).toBe(
      '8 ธ.ค. 2026 14:00'
    )
    const server = buildRows(candles, 'H1', 0.01, 'server')
    expect(formatBarTime(server[0].display, 'H1', 'server')).toBe(
      '8 ธ.ค. 2026 09:00'
    )
  })

  it('uses the broker date for daily bars', () => {
    const day = c(1, 2, 0, 1, Date.parse('2026-12-07T22:00:00Z') / 1000)
    day.server = Date.parse('2026-12-08T00:00:00Z') / 1000
    const [row] = buildRows([day], 'D1', 0.01, 'thai')
    expect(formatBarTime(row.display, 'D1', 'thai')).toBe('8 ธ.ค. 2026')
  })

  it('filters by direction, pattern and visible range', () => {
    const rows = buildRows(candles, 'H1', 0.01, 'thai')
    const base = { sessions: [], patterns: [], directions: [] }
    expect(filterRows(rows, { ...base, directions: ['up'] })).toHaveLength(2)
    expect(
      filterRows(rows, { ...base, patterns: ['inside'] }).map((r) => r.index)
    ).toEqual([1])
    expect(filterRows(rows, { ...base, indexRange: [1, 2] })).toHaveLength(2)
    expect(summarize(rows).upPct).toBeCloseTo(66.67, 1)
  })

  it('finds the bar a trade time falls in', () => {
    expect(barIndexAt(candles, t0 + 3700)).toBe(1)
    expect(barIndexAt(candles, t0 - 1)).toBe(-1)
  })

  it('filters by price delivery phase and writes it to CSV', () => {
    const phases: PhaseBar[] = [
      { phase: 'consolidation', dir: 0 },
      { phase: 'expansion', dir: 1 },
      { phase: 'retracement', dir: -1 },
    ]
    const base = { sessions: [], patterns: [], directions: [] }
    const rows = buildRows(candles, 'H1', 0.01, 'thai', phases)
    expect(filterRows(rows, { ...base, phases: ['expansion'] })).toHaveLength(1)
    expect(
      filterRows(rows, { ...base, phases: ['consolidation', 'retracement'] })
    ).toHaveLength(2)
    expect(buildRows(candles, 'H1', 0.01, 'thai')[0].phase).toBeNull()
    const lines = toCsv(rows, 2, 'thai').split('\n')
    expect(lines[0].endsWith(',patterns,phase,sd_extreme')).toBe(true)
    expect(lines[2].endsWith(',expansion_up,')).toBe(true)
    expect(lines[3].endsWith(',retracement_down,')).toBe(true)
  })

  it('filters by bars past ±3 SD and writes them to CSV', () => {
    const base = { sessions: [], patterns: [], directions: [] }
    const rows = buildRows(candles, 'H1', 0.01, 'thai', undefined, [0, 1, -1])
    expect(rows[0].sdExtreme).toBe(0)
    expect(
      filterRows(rows, { ...base, sdExtremes: [1] }).map((r) => r.index)
    ).toEqual([1])
    expect(filterRows(rows, { ...base, sdExtremes: [1, -1] })).toHaveLength(2)
    expect(filterRows(rows, { ...base, sdExtremes: [] })).toHaveLength(3)
    const lines = toCsv(rows, 2, 'thai').split('\n')
    expect(lines[2].endsWith(',+3')).toBe(true)
    expect(lines[3].endsWith(',-3')).toBe(true)
  })

  it('writes CSV with a header row', () => {
    const csv = toCsv(buildRows(candles, 'H1', 0.01, 'thai'), 2, 'thai')
    const lines = csv.split('\n')
    expect(lines).toHaveLength(4)
    expect(lines[0].startsWith('time_thai,time_utc,open')).toBe(true)
    expect(
      lines[1].startsWith('2026-12-08 14:00,2026-12-08 07:00,2650.00')
    ).toBe(true)
  })
})
