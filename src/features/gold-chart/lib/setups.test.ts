import { describe, expect, it } from 'vitest'
import { RED } from '@/features/entry-rules/lib/scenario'
import { type OhlcBar } from './phases'
import { detectPendingSetups, detectSetups, setupStats } from './setups'

const b = (
  open: number,
  high: number,
  low: number,
  close: number
): OhlcBar => ({ open, high, low, close })

/**
 * The Buy drawn on the /entry-rules page (example 1), then a bar that comes
 * back to the Buy Limit and two bars that run to R.
 * Reference 5 (T = 23, B = 17, W = 16.3), R = 27 (open of bar 2),
 * L = 12.4 (bar 8), P = 12.6 (open of the PA bar 9), step 8 = bar 15
 * (low 18 = the limit).
 */
const page: OhlcBar[] = RED.candles.slice(0, 16).map((c) => ({ ...c }))
const buyBars: OhlcBar[] = [
  ...RED.candles.map((c) => ({ ...c })), // 16 fills the limit at 18
  b(21, 24, 20.8, 23.8), // 17
  b(23.8, 27.2, 23.5, 27), // 18 reaches TP = R
]

const POINT = 0.01
const buysOf = (bars: OhlcBar[]) =>
  detectSetups(bars, POINT).filter((s) => s.side === 'buy')

describe('detectSetups', () => {
  it('finds the 8 steps of the page example, fills the limit and hits TP', () => {
    const buys = buysOf(buyBars)
    expect(buys).toHaveLength(1)
    const s = buys[0]
    expect(s.refIdx).toBe(5)
    expect(s.steps).toEqual([6, 7, 8, 9, 9, 12, 13, 15])
    expect(s.level).toBe(23)
    expect(s.wick).toBe(16.3)
    expect(s.target).toBe(27)
    expect(s.support).toBe(12.6)
    expect(s.entry).toBe(18)
    expect(s.fillIdx).toBe(16)
    expect(s.sl).toBe(12.6)
    expect(s.tp).toBe(27)
    expect(s.outcome).toBe('tp')
    expect(s.exitIdx).toBe(18)
    expect(s.points).toBeCloseTo(900, 3)
  })

  it('finds the same setup as a Sell when the chart is upside down', () => {
    const mirrored = buyBars.map((x) => b(-x.open, -x.low, -x.high, -x.close))
    const sells = detectSetups(mirrored, POINT).filter((s) => s.side === 'sell')
    expect(sells).toHaveLength(1)
    expect(sells[0].steps).toEqual([6, 7, 8, 9, 9, 12, 13, 15])
    expect(sells[0].entry).toBe(-18)
    expect(sells[0].sl).toBe(-12.6)
    expect(sells[0].tp).toBe(-27)
    expect(sells[0].outcome).toBe('tp')
  })

  it('cancels the limit when price runs to R before coming back', () => {
    const bars = [...page, b(21.3, 27.1, 21, 26.9), b(26.9, 27, 17, 17.5)]
    expect(buysOf(bars)).toEqual([])
  })

  it('drops the setup when the pullback touches P (rule 7)', () => {
    const bars = buyBars.map((x) => ({ ...x }))
    bars[14] = b(20, 20.4, 12.6, 18.8)
    expect(buysOf(bars)).toEqual([])
  })

  it('drops the setup when the reference is not the longest body', () => {
    const bars = buyBars.map((x) => ({ ...x }))
    bars[2] = b(27, 27.3, 20.2, 20.5) // body 6.5 > the reference's 6
    expect(buysOf(bars).filter((s) => s.refIdx === 5)).toEqual([])
  })

  it('counts SL when price falls to P after the fill', () => {
    const bars = [...page, b(21.3, 21.8, 17.9, 21), b(21, 21.2, 12, 12.5)]
    const [s] = buysOf(bars)
    expect(s.outcome).toBe('sl')
    expect(s.points).toBeCloseTo(-540, 3)
    expect(setupStats([s])).toMatchObject({ count: 1, sl: 1, winPct: 0 })
  })

  it('returns nothing for too few bars', () => {
    expect(detectSetups(buyBars.slice(0, 5), POINT)).toEqual([])
  })
})

describe('detectPendingSetups', () => {
  it('shows the Buy forming on the newest bars, step 6 of 8', () => {
    const bars = buyBars.slice(0, 13)
    expect(buysOf(bars)).toEqual([])
    const p = detectPendingSetups(bars, POINT).find(
      (s) => s.side === 'buy' && s.refIdx === 5
    )
    expect(p).toBeDefined()
    expect(p!.steps).toEqual([6, 7, 8, 9, 9, 12])
    expect(p!.level).toBe(23)
    expect(p!.support).toBe(12.6)
    expect(p!.limit).toBeNull()
    expect(p!.barsLeft).toBeGreaterThan(0)
  })

  it('shows the Buy Limit waiting after step 8', () => {
    const p = detectPendingSetups(page, POINT).find(
      (s) => s.side === 'buy' && s.refIdx === 5
    )
    expect(p!.steps).toHaveLength(8)
    expect(p!.limit).toBe(18)
  })

  it('drops a setup once its limit filled', () => {
    const p = detectPendingSetups(buyBars, POINT).filter(
      (s) => s.side === 'buy' && s.refIdx === 5
    )
    expect(p).toEqual([])
  })
})
