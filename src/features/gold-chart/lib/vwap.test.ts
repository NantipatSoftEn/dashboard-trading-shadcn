import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import {
  computeVwap,
  effectiveVwapPeriod,
  periodKey,
  vwapPeriodsFor,
} from './vwap'

const H = 3600
// Monday 2026-12-07 00:00 broker time, read as UTC
const MON = Date.UTC(2026, 11, 7) / 1000

function bar(server: number, price: number, volume: number): Candle {
  return {
    utc: server,
    server,
    open: price,
    high: price,
    low: price,
    close: price,
    volume,
    spread: 0,
  }
}

describe('vwap', () => {
  it('weights the typical price by tick volume', () => {
    const r = computeVwap([bar(MON, 100, 1), bar(MON + H, 110, 3)], 'day')
    expect(r[0].vwap).toBeCloseTo(100)
    expect(r[0].sd).toBeCloseTo(0)
    // (100×1 + 110×3) / 4 = 107.5
    expect(r[1].vwap).toBeCloseTo(107.5)
    // variance = (1×7.5² + 3×2.5²) / 4 = 18.75
    expect(r[1].sd).toBeCloseTo(Math.sqrt(18.75))
    expect(r[1].start).toBe(0)
  })

  it('uses (H+L+C)/3 as the price', () => {
    const b: Candle = { ...bar(MON, 0, 5), high: 12, low: 3, close: 6 }
    expect(computeVwap([b], 'day')[0].vwap).toBeCloseTo(7)
  })

  it('restarts at each new broker day, week and month', () => {
    const bars = [
      bar(MON + 22 * H, 100, 1),
      bar(MON + 24 * H, 200, 1), // Tuesday
      bar(MON + 7 * 24 * H, 300, 1), // next Monday
    ]
    const day = computeVwap(bars, 'day')
    expect(day.map((p) => p.start)).toEqual([0, 1, 2])
    expect(day[1].vwap).toBeCloseTo(200)
    const week = computeVwap(bars, 'week')
    expect(week.map((p) => p.start)).toEqual([0, 0, 2])
    expect(week[1].vwap).toBeCloseTo(150)
    // Sunday belongs to the week that started the Monday before
    expect(periodKey(MON - H, 'week')).toBe(periodKey(MON - 6 * 24 * H, 'week'))
    expect(periodKey(MON, 'week')).not.toBe(periodKey(MON - H, 'week'))
    const month = computeVwap(
      [bar(MON, 100, 1), bar(Date.UTC(2027, 0, 1) / 1000, 200, 1)],
      'month'
    )
    expect(month.map((p) => p.start)).toEqual([0, 1])
  })

  it('counts a bar without ticks with a weight of one', () => {
    const r = computeVwap([bar(MON, 100, 0), bar(MON + H, 200, 0)], 'day')
    expect(r[1].vwap).toBeCloseTo(150)
  })

  it('offers only periods longer than one bar', () => {
    expect(vwapPeriodsFor('H4')).toEqual(['day', 'week', 'month'])
    expect(vwapPeriodsFor('D1')).toEqual(['week', 'month'])
    expect(vwapPeriodsFor('W1')).toEqual(['month'])
    expect(vwapPeriodsFor('MN1')).toEqual([])
    expect(effectiveVwapPeriod('D1', 'day')).toBe('week')
    expect(effectiveVwapPeriod('H1', 'month')).toBe('month')
    expect(effectiveVwapPeriod('MN1', 'day')).toBeNull()
  })
})
