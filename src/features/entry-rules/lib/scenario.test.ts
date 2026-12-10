import { describe, expect, it } from 'vitest'
import { RULE_STEPS } from './rules'
import { CANDLES, drawnAtr, flipCandle, LEVELS, REF } from './scenario'

/** The drawing has to obey the rules it explains. */
describe('drawn Buy scenario', () => {
  const c = CANDLES
  const { S, W, R, S2, L } = LEVELS

  it('reference is a big green candle and sets S, W, R', () => {
    const ref = c[REF]
    expect(ref.close).toBeGreaterThan(ref.open)
    expect(ref.close - ref.open).toBeGreaterThanOrEqual(drawnAtr(REF))
    expect([ref.open, ref.low, ref.close]).toEqual([S, W, R])
    expect(c[0].open).toBe(S2)
  })

  it('walks the 8 rules on the bars the page highlights', () => {
    const at = (n: number) => RULE_STEPS.find((s) => s.num === n)!.upto
    // no close under S before step 1
    for (let i = REF + 1; i < at(1); i++) expect(c[i].close).toBeGreaterThan(S)
    expect(c[at(1)].close).toBeLessThan(S - 0.1 * drawnAtr(at(1)))
    expect(c[at(2)].low).toBeLessThan(W)
    expect(c[9].low).toBe(L)
    expect(Math.min(...c.slice(REF + 1).map((b) => b.low))).toBe(L)
    expect(c[10].low).toBeGreaterThan(L)
    expect(L).toBeGreaterThan(S2)
    const b5 = c[at(5)]
    expect(b5.close).toBeGreaterThan(b5.open)
    expect(b5.close).toBeGreaterThan(c[at(5) - 1].high)
    const b6 = c[at(6)]
    expect(b6.high).toBeGreaterThanOrEqual(S)
    expect(b6.close).toBeGreaterThan(S)
    const b7 = c[at(7)]
    expect(b7.high).toBeLessThan(R)
    expect(b7.close).toBeGreaterThan(S)
    const b8 = c[at(8)]
    expect(b8.low).toBeLessThanOrEqual(S + 0.5 * drawnAtr(at(8)))
    expect(b8.close).toBeGreaterThan(S)
    expect(b8.close).toBe(LEVELS.entry)
    expect(LEVELS.slStep8).toBeLessThan(b8.low)
    expect(LEVELS.tp).toBeLessThan(R)
  })

  it('flips into a Sell picture', () => {
    const f = flipCandle(c[REF])
    expect(f.close).toBeLessThan(f.open)
    expect(f.high).toBeGreaterThan(f.low)
  })
})
