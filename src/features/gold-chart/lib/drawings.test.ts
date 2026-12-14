import { describe, expect, it } from 'vitest'
import {
  defaultDrawingColor,
  distToSegment,
  type DrawingGeometry,
  fibPrice,
  hitTest,
  logicalOfTime,
  magnetPrice,
  timeOfLogical,
} from './drawings'

const H = 3600
const D = 86400
// Mon..Fri D1 bars, then the next Monday (weekend gap)
const MON = Date.UTC(2026, 11, 7) / 1000
const d1 = [0, 1, 2, 3, 4, 7].map((d) => MON + d * D)

describe('time <-> bar position', () => {
  it('maps bar opens to whole indexes and back', () => {
    d1.forEach((t, i) => {
      expect(logicalOfTime(d1, 'D1', t)).toBe(i)
      expect(timeOfLogical(d1, 'D1', i)).toBe(t)
    })
  })

  it('puts an H1 time part way through its D1 bar', () => {
    expect(logicalOfTime(d1, 'D1', MON + 12 * H)).toBeCloseTo(0.5)
  })

  it('does not stretch Friday over the weekend', () => {
    // Friday 12:00 is half way through Friday, not 1/6 of Fri..Mon
    expect(logicalOfTime(d1, 'D1', MON + 4 * D + 12 * H)).toBeCloseTo(4.5)
  })

  it('extends past both ends with the nominal bar length', () => {
    expect(logicalOfTime(d1, 'D1', MON + 9 * D)).toBe(7)
    expect(timeOfLogical(d1, 'D1', 7)).toBe(MON + 9 * D)
    expect(logicalOfTime(d1, 'D1', MON - 2 * D)).toBe(-2)
    expect(timeOfLogical(d1, 'D1', -2)).toBe(MON - 2 * D)
  })
})

describe('fib', () => {
  it('level 1 is the first point, 0 the second', () => {
    expect(fibPrice(4000, 4100, 1)).toBe(4000)
    expect(fibPrice(4000, 4100, 0)).toBe(4100)
    expect(fibPrice(4000, 4100, 0.5)).toBe(4050)
    expect(fibPrice(4000, 4100, 0.618)).toBeCloseTo(4038.2)
  })
})

describe('magnet', () => {
  const bar = { open: 10, high: 20, low: 0, close: 15 }
  const yOf = (p: number) => 100 - p * 4 // price 20 -> y 20, price 0 -> y 100

  it('sticks to the nearest OHLC within reach', () => {
    expect(magnetPrice(bar, 25, yOf, 40)).toBe(20)
    expect(magnetPrice(bar, 45, yOf, 40)).toBe(15)
  })

  it('leaves the pointer alone when every price is far', () => {
    expect(magnetPrice(bar, 200, yOf, 40)).toBeNull()
  })
})

describe('hit testing', () => {
  it('measures distance to a segment and a ray', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 10, y: 0 }
    expect(distToSegment({ x: 5, y: 3 }, a, b)).toBe(3)
    expect(distToSegment({ x: 20, y: 0 }, a, b)).toBe(10)
    expect(distToSegment({ x: 20, y: 0 }, a, b, true)).toBe(0)
  })

  const trend: DrawingGeometry = {
    kind: 'trend',
    pts: [
      { x: 100, y: 100 },
      { x: 200, y: 50 },
    ],
    extendRight: false,
  }

  it('finds handles of the selected line first', () => {
    expect(hitTest(trend, { x: 102, y: 101 }, 800, 6, true)).toBe(0)
    expect(hitTest(trend, { x: 199, y: 52 }, 800, 6, true)).toBe(1)
    expect(hitTest(trend, { x: 102, y: 101 }, 800, 6, false)).toBe('body')
  })

  it('hits a trendline only past its end when extended', () => {
    const far = { x: 300, y: 0 }
    expect(hitTest(trend, far, 800, 6, false)).toBeNull()
    expect(hitTest({ ...trend, extendRight: true }, far, 800, 6, false)).toBe(
      'body'
    )
  })

  it('hits a horizontal line anywhere across', () => {
    const h: DrawingGeometry = {
      kind: 'hline',
      pts: [{ x: 10, y: 80 }],
      extendRight: false,
    }
    expect(hitTest(h, { x: 700, y: 83 }, 800, 6, true)).toBe('body')
    expect(hitTest(h, { x: 700, y: 90 }, 800, 6, true)).toBeNull()
  })

  it('hits a fib level inside its span', () => {
    const f: DrawingGeometry = {
      kind: 'fib',
      pts: [
        { x: 100, y: 200 },
        { x: 300, y: 0 },
      ],
      extendRight: false,
      levels: [0, 47, 76, 100, 124, 157, 200],
    }
    expect(hitTest(f, { x: 250, y: 125 }, 800, 6, false)).toBe('body')
    expect(hitTest(f, { x: 500, y: 125 }, 800, 6, false)).toBeNull()
  })
})

it('new lines take the colour of the timeframe', () => {
  expect(defaultDrawingColor('MN1')).toBe('mn')
  expect(defaultDrawingColor('W1')).toBe('w1')
  expect(defaultDrawingColor('D1')).toBe('d1')
  expect(defaultDrawingColor('H4')).toBe('h4')
  expect(defaultDrawingColor('H1')).toBe('other')
})
