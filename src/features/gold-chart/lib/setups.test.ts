import { describe, expect, it } from 'vitest'
import { type OhlcBar } from './phases'
import { detectPendingSetups, detectSetups, setupStats } from './setups'

const b = (
  open: number,
  high: number,
  low: number,
  close: number
): OhlcBar => ({ open, high, low, close })

/**
 * A Buy that follows the 8 rules:
 * swing high 6 (R body 124), older swing low 2 (S2 body 92),
 * reference swing low 9 (S = 105, W = 103).
 */
const buyBars: OhlcBar[] = [
  b(110, 111, 108, 109),
  b(109, 110, 104, 105),
  b(105, 106, 90, 92), // 2 older support S2
  b(92, 99, 91, 98),
  b(98, 103, 97, 102),
  b(102, 121, 101, 120),
  b(120, 126, 119, 124), // 6 swing high, R = 124
  b(124, 125, 115, 116),
  b(116, 117, 110, 111),
  b(111, 112, 103, 105), // 9 reference: S = 105, W = 103
  b(105, 110, 104, 109),
  b(109, 114, 108, 113),
  b(113, 114, 107, 108),
  b(108, 109, 104, 104.5), // 13 step 1: below S
  b(104.5, 105, 98, 99), // 14 step 2: below W
  b(99, 100, 96, 97), // 15 step 3: lowest low
  b(97, 99, 96.5, 98.5), // 16 step 4: higher low, S2 untouched
  b(98.5, 103, 98, 102.5), // 17 step 5: closes above the previous high
  b(102.5, 107, 102, 106.5), // 18 step 6: back above S
  b(106.5, 112, 110, 111), // 19 step 7: below R
  b(111, 111.5, 105.5, 107), // 20 step 8: dips to S, closes above
  b(107, 115, 106, 114),
  b(114, 124, 113, 123.8), // 22 reaches TP (R - 50 points)
]

const POINT = 0.01

describe('detectSetups', () => {
  it('finds the 8 steps of a Buy and its TP', () => {
    const buys = detectSetups(buyBars, POINT).filter((s) => s.side === 'buy')
    expect(buys).toHaveLength(1)
    const s = buys[0]
    expect(s.refIdx).toBe(9)
    expect(s.steps).toEqual([13, 14, 15, 16, 17, 18, 19, 20])
    expect(s.level).toBe(105)
    expect(s.target).toBe(124)
    expect(s.beyond).toBe(92)
    expect(s.entry).toBe(107)
    expect(s.sl).toBeCloseTo(105, 6)
    expect(s.tp).toBeCloseTo(123.5, 6)
    expect(s.outcome).toBe('tp')
    expect(s.exitIdx).toBe(22)
    expect(s.points).toBeCloseTo(1650, 3)
  })

  it('finds the same setup as a Sell when the chart is upside down', () => {
    const mirrored = buyBars.map((x) => b(-x.open, -x.low, -x.high, -x.close))
    const sells = detectSetups(mirrored, POINT).filter((s) => s.side === 'sell')
    expect(sells).toHaveLength(1)
    expect(sells[0].steps).toEqual([13, 14, 15, 16, 17, 18, 19, 20])
    expect(sells[0].entry).toBe(-107)
    expect(sells[0].sl).toBeCloseTo(-105, 6)
    expect(sells[0].tp).toBeCloseTo(-123.5, 6)
    expect(sells[0].outcome).toBe('tp')
  })

  it('drops the setup when the low reaches the next support (rule 4)', () => {
    const bars = buyBars.map((x) => ({ ...x }))
    bars[15] = b(99, 100, 91.5, 97) // down to S2 = 92
    expect(detectSetups(bars, POINT).filter((s) => s.side === 'buy')).toEqual(
      []
    )
  })

  it('counts SL when price falls under the step-8 low', () => {
    const bars = buyBars.slice(0, 21)
    bars.push(b(107, 108, 104, 104.5))
    const [s] = detectSetups(bars, POINT).filter((x) => x.side === 'buy')
    expect(s.outcome).toBe('sl')
    expect(s.points).toBeCloseTo(-200, 3)
    expect(setupStats([s])).toMatchObject({ count: 1, sl: 1, winPct: 0 })
  })

  it('returns nothing for too few bars', () => {
    expect(detectSetups(buyBars.slice(0, 5), POINT)).toEqual([])
  })
})

describe('detectPendingSetups', () => {
  it('shows the Buy forming on the newest bars, step 5 of 8', () => {
    const bars = buyBars.slice(0, 18)
    expect(detectSetups(bars, POINT).filter((s) => s.side === 'buy')).toEqual(
      []
    )
    const p = detectPendingSetups(bars, POINT).find((s) => s.side === 'buy')
    expect(p).toBeDefined()
    expect(p!.refIdx).toBe(9)
    expect(p!.steps).toEqual([13, 14, 15, 16, 17])
    expect(p!.level).toBe(105)
    expect(p!.target).toBe(124)
    expect(p!.barsLeft).toBeGreaterThan(0)
  })

  it('drops a setup once it has all 8 steps', () => {
    const p = detectPendingSetups(buyBars, POINT).filter(
      (s) => s.side === 'buy' && s.refIdx === 9
    )
    expect(p).toEqual([])
  })
})
