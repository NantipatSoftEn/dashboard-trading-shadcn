import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import { CHAIN_BASE, dayCandles, summarizeDayCandles } from './day-candles'

const DAY = 86400
const WEEK = 7 * DAY
// Monday 2026-01-05 00:00 broker time
const MON = Date.UTC(2026, 0, 5) / 1000

function bar(t: number, o: number, h: number, l: number, c: number): Candle {
  return {
    utc: t,
    server: t,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: 0,
    spread: 0,
  }
}

// Two weeks: Monday +10%, Tuesday, then Monday -5% a week later
const candles = [
  bar(MON, 100, 112, 98, 110),
  bar(MON + DAY, 110, 210, 105, 106),
  bar(MON + WEEK - DAY, 200, 201, 199, 200), // Sunday stub
  bar(MON + WEEK, 200, 204, 188, 190),
]

describe('dayCandles', () => {
  it('keeps only the chosen weekday and folds the Sunday stub into Monday', () => {
    const bars = dayCandles(candles, 1, 'real', 0.01)
    expect(bars.map((b) => b.index)).toEqual([0, 3])
    expect(bars[1]).toMatchObject({ open: 200, high: 204, low: 188 })
    expect(bars[1].rangePts).toBeCloseTo(1600)
  })

  it('chains each bar from the previous close, keeping its % shape', () => {
    const [a, b] = dayCandles(candles, 1, 'chain', 0.01)
    expect(a.draw.open).toBe(CHAIN_BASE)
    expect(a.draw.close).toBeCloseTo(110)
    expect(a.draw.high).toBeCloseTo(112)
    expect(b.draw.open).toBeCloseTo(110)
    expect(b.draw.close).toBeCloseTo(110 * 0.95)
    expect(b.draw.high).toBeCloseTo(110 * 1.02)
  })

  it('starts every bar at 0 in zero mode', () => {
    const [, b] = dayCandles(candles, 1, 'zero', 0.01)
    expect(b.draw.open).toBe(0)
    expect(b.draw.close).toBeCloseTo(-5)
    expect(b.draw.low).toBeCloseTo(-6)
  })

  it('applies the range and keep filter of the scope', () => {
    expect(
      dayCandles(candles, 1, 'real', 0.01, { from: MON + DAY })
    ).toHaveLength(1)
    expect(
      dayCandles(candles, 1, 'real', 0.01, { keep: (i) => i !== 0 })
    ).toHaveLength(1)
  })

  it('tags patterns against the previous trading day', () => {
    // Monday of week 2 vs the folded-in previous day (Tuesday of week 1): inside bar
    const [, b] = dayCandles(candles, 1, 'real', 0.01)
    expect(b.patterns).toContain('inside')
  })
})

describe('summarizeDayCandles', () => {
  it('counts colours, ranges, patterns and the chained result', () => {
    const s = summarizeDayCandles(dayCandles(candles, 1, 'chain', 0.01))
    expect(s.count).toBe(2)
    expect(s.green).toBe(1)
    expect(s.red).toBe(1)
    expect(s.avgRangePct).toBeCloseTo((14 + 8) / 2)
    expect(s.cumulativePct).toBeCloseTo((1.1 * 0.95 - 1) * 100)
    expect(s.patterns.find((p) => p.label === 'Inside')?.pct).toBe(50)
  })

  it('returns nulls for no bars', () => {
    const s = summarizeDayCandles([])
    expect(s.avgRangePct).toBeNull()
    expect(s.cumulativePct).toBeNull()
  })
})
