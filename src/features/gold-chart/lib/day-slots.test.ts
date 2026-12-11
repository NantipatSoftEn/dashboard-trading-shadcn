import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import { dayHistory, slotStats, thaiOffsetHours } from './day-slots'

const H = 3600
// Monday 2026-01-05 00:00 broker time
const MON = Date.UTC(2026, 0, 5) / 1000

function bar(t: number, o: number, h: number, l: number, c: number): Candle {
  return {
    utc: t - 2 * H,
    server: t,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: 0,
    spread: 0,
  }
}

/** Six H4 bars of one day from [open, high, low, close] */
function day(start: number, bars: [number, number, number, number][]) {
  return bars.map(([o, h, l, c], i) => bar(start + i * 4 * H, o, h, l, c))
}

describe('dayHistory', () => {
  it('builds the D1 bar from the H4 slots and drops weekend bars', () => {
    const candles = [
      bar(MON - 2 * H, 99, 99, 99, 99), // Sunday evening
      ...day(MON, [
        [100, 102, 99, 101],
        [101, 101, 97, 98],
        [98, 100, 97, 99],
        [99, 104, 99, 103],
        [103, 105, 102, 104],
        [104, 104, 102, 103],
      ]),
      ...day(MON + 86400, [
        [103, 106, 103, 105],
        [105, 105, 100, 101],
      ]),
    ]
    const [a, b] = dayHistory(candles, 0.01)
    expect(a).toMatchObject({
      open: 100,
      high: 105,
      low: 97,
      close: 103,
      highSlot: 4,
      lowSlot: 1, // ties with slot 2: earlier wins
      firstHigh: 102,
      firstLow: 99,
      dir: 1,
      complete: true,
    })
    expect(a.bars[0].index).toBe(1)
    expect(a.range).toBeCloseTo(800)
    expect(b).toMatchObject({ complete: false, dir: -1, highSlot: 0 })
  })
})

describe('slotStats', () => {
  it('counts day High/Low per slot on complete days only', () => {
    const candles = [
      ...day(MON, [
        [100, 102, 99, 101],
        [101, 101, 97, 98],
        [98, 100, 98, 99],
        [99, 104, 99, 103],
        [103, 105, 102, 104],
        [104, 104, 102, 103],
      ]),
      ...day(MON + 86400, [[103, 106, 103, 105]]),
    ]
    const s = slotStats(candles, 0.01)
    expect(s.days).toBe(2)
    expect(s.rows[0].count).toBe(2)
    expect(s.rows[0].green).toEqual({ hit: 2, of: 2 })
    expect(s.rows[4].dayHigh).toEqual({ hit: 1, of: 1 })
    expect(s.rows[1].dayLow).toEqual({ hit: 1, of: 1 })
    expect(s.rows[0].dayHigh).toEqual({ hit: 0, of: 1 })

    // Keep slot 4 of day 1 only
    const k = slotStats(candles, 0.01, { keep: (i) => i === 4 })
    expect(k.days).toBe(0)
    expect(k.rows[0].count).toBe(0)
    expect(k.rows[4].count).toBe(1)
    expect(k.rows[4].dayHigh).toEqual({ hit: 1, of: 1 })
    expect(k.rows[1].dayLow).toEqual({ hit: 0, of: 0 })
    expect(dayHistory(candles, 0.01, { to: MON })).toHaveLength(1)
  })
})

describe('thaiOffsetHours', () => {
  it('is 5 for a GMT+2 server', () => {
    expect(thaiOffsetHours(bar(MON, 1, 1, 1, 1))).toBe(5)
  })
})
