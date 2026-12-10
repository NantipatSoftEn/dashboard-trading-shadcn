import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import { computeSdBands, sdExtreme, sdExtremes } from './sd-bands'

const bar = (close: number, high = close, low = close): Candle =>
  ({ close, high, low, open: close }) as Candle

describe('computeSdBands', () => {
  it('is null until there are enough closes', () => {
    const out = computeSdBands([bar(1), bar(2), bar(3)], 3)
    expect(out[0]).toBeNull()
    expect(out[1]).toBeNull()
    expect(out[2]?.mean).toBeCloseTo(2)
  })

  it('uses the population SD of the last N closes', () => {
    const closes = [10, 2, 4, 4, 4, 5, 5, 7, 9]
    const out = computeSdBands(
      closes.map((c) => bar(c)),
      8
    )
    // last 8 = 2,4,4,4,5,5,7,9 -> mean 5, SD 2
    expect(out[8]?.mean).toBeCloseTo(5)
    expect(out[8]?.sd).toBeCloseTo(2)
    // first window includes the 10
    expect(out[7]?.mean).toBeCloseTo(41 / 8)
  })
})

describe('sdExtreme', () => {
  const p = { mean: 100, sd: 2 }
  it('flags highs above +3 SD and lows below -3 SD', () => {
    expect(sdExtreme(bar(105, 107, 104), p)).toBe(1)
    expect(sdExtreme(bar(95, 96, 93), p)).toBe(-1)
    expect(sdExtreme(bar(100, 106, 94), p)).toBe(0)
  })
  it('picks the side it went further when both are crossed', () => {
    expect(sdExtreme(bar(100, 110, 93), p)).toBe(1)
    expect(sdExtreme(bar(100, 107, 80), p)).toBe(-1)
  })
  it('ignores bars without bands or with zero SD', () => {
    expect(sdExtreme(bar(200), null)).toBe(0)
    expect(sdExtreme(bar(200), { mean: 100, sd: 0 })).toBe(0)
  })
  it('maps bars to points', () => {
    expect(sdExtremes([bar(1), bar(200, 200)], [null, p])).toEqual([0, 1])
  })
})
