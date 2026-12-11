import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import { rangeBounds, reversalFrom, type RunRule, runStats } from './runs'

const DAY = 86400
const T0 = Date.UTC(2026, 0, 5) / 1000

function bar(i: number, o: number, h: number, l: number, c: number): Candle {
  const t = T0 + i * DAY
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

const POINT = 0.01
const PTS: RunRule = { id: 'a', minRun: 10000, reversal: 5000, unit: 'points' }
const HALF: RunRule = { id: 'b', minRun: 2500, reversal: 50, unit: 'pct' }

describe('reversalFrom', () => {
  it('measures a green bar from its High down, own close first', () => {
    const c = [bar(0, 2000, 2100, 1990, 2090)]
    const r = reversalFrom(c, 0, 0)
    expect(r.up).toBe(true)
    expect(r.back).toBeCloseTo(10)
    expect(r.complete).toBe(true)
  })

  it('keeps the run bar extreme even when the next bar goes further', () => {
    const c = [
      bar(0, 1900, 2000, 1900, 2000),
      // Up to 2030 then down to 1970: 30 below the run bar's High, not 60
      bar(1, 2000, 2030, 1970, 1980),
    ]
    expect(reversalFrom(c, 0, 1).back).toBeCloseTo(30)
  })

  it('measures a red bar from its Low up', () => {
    const c = [bar(0, 2100, 2100, 2000, 2010), bar(1, 2010, 2060, 2005, 2050)]
    const r = reversalFrom(c, 0, 1)
    expect(r.up).toBe(false)
    expect(r.back).toBeCloseTo(60)
  })

  it('looks only `lookahead` bars ahead', () => {
    const c = [
      bar(0, 2000, 2100, 2000, 2100),
      bar(1, 2100, 2110, 2080, 2090),
      bar(2, 2090, 2090, 1990, 2000),
    ]
    expect(reversalFrom(c, 0, 1).back).toBeCloseTo(20)
    expect(reversalFrom(c, 0, 2).back).toBeCloseTo(110)
    expect(reversalFrom(c, 0, 3).complete).toBe(false)
  })
})

describe('runStats', () => {
  it('counts runs in points and the fixed reversal', () => {
    const c = [
      bar(0, 2000, 2100, 2000, 2100), // run 10000, next low 2040: back 6000
      bar(1, 2100, 2110, 2040, 2060), // run 7000, not counted
      bar(2, 2060, 2160, 2060, 2150), // run 10000, back 3000 by next bar
      bar(3, 2150, 2155, 2130, 2140),
    ]
    const r = runStats(c, POINT, PTS, 1)
    expect(r.reached).toBe(2)
    expect(r.reversed).toBe(1)
    expect(r.pct).toBeCloseTo(50)
    expect(r.up).toEqual({ reached: 2, reversed: 1, pending: 0 })
    expect(r.bars.map((b) => b.index)).toEqual([0, 2])
  })

  it('needs half of the bar’s own range for a % rule', () => {
    const c = [
      bar(0, 2000, 2040, 2000, 2040), // run 4000, needs 2000
      bar(1, 2040, 2045, 2025, 2030), // back 1500: no
      bar(2, 2030, 2060, 2030, 2060), // run 3000, needs 1500
      bar(3, 2060, 2060, 2040, 2050), // back 2000: yes
    ]
    const r = runStats(c, POINT, HALF, 1)
    expect(r.bars.map((b) => [b.index, b.reversed])).toEqual([
      [0, false],
      [2, true],
    ])
    expect(r.bars[0].needed).toBeCloseTo(2000)
    expect(r.bars[1].needed).toBeCloseTo(1500)
  })

  it('marks the last bar pending until its window has passed', () => {
    const c = [bar(0, 2000, 2100, 2000, 2100)]
    const r = runStats(c, POINT, PTS, 1)
    expect(r.pending).toBe(1)
    expect(r.pct).toBeNull()
  })

  it('limits run bars by broker time', () => {
    const c = [
      bar(0, 2000, 2100, 2000, 2000),
      bar(1, 2000, 2100, 2000, 2000),
      bar(2, 2000, 2100, 2000, 2000),
    ]
    expect(runStats(c, POINT, PTS, 0, T0 + DAY).reached).toBe(2)
    expect(runStats(c, POINT, PTS, 0, undefined, T0 + DAY).reached).toBe(2)
  })
})

describe('rangeBounds', () => {
  it('counts back whole years from the newest bar', () => {
    expect(rangeBounds('all', 1000)).toEqual([undefined, undefined])
    const [from] = rangeBounds('1y', T0)
    expect(T0 - from!).toBeCloseTo(365.25 * DAY)
  })
})
