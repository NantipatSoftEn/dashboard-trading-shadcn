import { describe, expect, it } from 'vitest'
import { GREEN_STEPS, RED_STEPS } from './rules'
import { drawnAtr, flipCandle, GREEN, RED } from './scenario'

const body = (b: { open: number; close: number }) => Math.abs(b.close - b.open)

/** The drawings have to obey the rules they explain. */
describe('example 1: red reference, down leg first', () => {
  const c = RED.candles
  const { T, B, W, R, S2, L, P } = RED.levels as Required<typeof RED.levels>
  const at = (n: number) => RED_STEPS.find((s) => s.num === n)!.upto

  it('reference is the red candle with the longest body', () => {
    const ref = c[RED.ref]
    expect(ref.close).toBeLessThan(ref.open)
    expect(body(ref)).toBeGreaterThanOrEqual(drawnAtr(c, RED.ref))
    const last20 = c.slice(Math.max(0, RED.ref - 19), RED.ref + 1)
    expect(Math.max(...last20.map(body))).toBe(body(ref))
    expect([ref.open, ref.close, ref.low]).toEqual([T, B, W])
    // the bars before it walk down
    expect(c[0].high).toBeGreaterThan(ref.high)
  })

  it('R is the open of an older big red candle above T', () => {
    const older = c[RED.lineFrom.R!]
    expect(older.close).toBeLessThan(older.open)
    expect(body(older)).toBeGreaterThanOrEqual(drawnAtr(c, RED.lineFrom.R!))
    expect(older.open).toBe(R)
    expect(R).toBeGreaterThan(T)
  })

  it('walks the 8 rules on the bars the page highlights', () => {
    const atr = (i: number) => drawnAtr(c, i)
    expect(c[at(1)].close).toBeLessThan(B - 0.1 * atr(at(1)))
    expect(c[at(1)].low).toBeGreaterThanOrEqual(W)
    expect(c[at(2)].low).toBeLessThan(W)
    expect(c[8].low).toBe(L)
    expect(Math.min(...c.slice(RED.ref + 1).map((b) => b.low))).toBe(L)
    expect(c[9].low).toBeGreaterThan(L)
    expect(L).toBeGreaterThan(S2 + 0.1 * atr(8))
    // step 5: a long red + long green pair, P = the green open
    const red = c[8]
    const pa = c[9]
    expect(red.close).toBeLessThan(red.open)
    expect(pa.close).toBeGreaterThan(pa.open)
    expect(pa.close).toBeGreaterThan(red.high)
    expect(body(red)).toBeGreaterThanOrEqual(atr(8))
    expect(body(pa)).toBeGreaterThanOrEqual(atr(9))
    expect(pa.open).toBe(P)
    // nothing reaches T before step 6
    for (let i = RED.ref + 1; i < at(6); i++) expect(c[i].high).toBeLessThan(T)
    const b6 = c[at(6)]
    expect(b6.high).toBeGreaterThanOrEqual(T)
    expect(b6.close).toBeGreaterThan(T)
    // step 7: pulls back without reaching P, and R is not touched
    for (let i = at(6) + 1; i <= at(8) - 1; i++) {
      expect(c[i].low).toBeGreaterThan(P + 0.1 * atr(i))
      expect(c[i].high).toBeLessThan(R)
    }
    expect(c[at(7)].close).toBeLessThan(c[at(6)].close)
    // step 8: green close above the previous high -> Buy Limit at its low
    const b8 = c[at(8) - 1]
    expect(b8.close).toBeGreaterThan(b8.open)
    expect(b8.close).toBeGreaterThan(c[at(8) - 2].high)
    expect(b8.low).toBe(RED.levels.limit)
    // the next bar comes back and fills it, above P
    const fill = c[at(8)]
    expect(fill.low).toBeLessThanOrEqual(RED.levels.limit!)
    expect(fill.low).toBeGreaterThan(P)
    expect(RED.levels.altW!).toBe(W)
    expect(RED.levels.altL!).toBe(L)
    expect(RED.levels.slP!).toBe(P)
    expect(RED.levels.tpR!).toBe(R)
    expect(R).toBeGreaterThan(RED.levels.limit!)
  })

  it('stays inside the drawn price range', () => {
    for (const b of c) {
      expect(b.low).toBeGreaterThanOrEqual(RED.priceMin)
      expect(b.high).toBeLessThanOrEqual(RED.priceMax)
    }
  })

  it('flips into a Sell picture with a big green reference', () => {
    const f = flipCandle(RED, c[RED.ref])
    expect(f.close).toBeGreaterThan(f.open)
    expect(f.high).toBeGreaterThan(f.low)
  })
})

describe('example 2: the first green drawing', () => {
  const c = GREEN.candles
  const { S, W, R, S2, L } = GREEN.levels as Required<typeof GREEN.levels>
  const at = (n: number) => GREEN_STEPS.find((s) => s.num === n)!.upto

  it('reference is a big green candle and sets S, W, R', () => {
    const ref = c[GREEN.ref]
    expect(ref.close).toBeGreaterThan(ref.open)
    expect(ref.close - ref.open).toBeGreaterThanOrEqual(drawnAtr(c, GREEN.ref))
    expect([ref.open, ref.low, ref.close]).toEqual([S, W, R])
    expect(c[0].open).toBe(S2)
  })

  it('walks the 8 rules on the bars the page highlights', () => {
    for (let i = GREEN.ref + 1; i < at(1); i++)
      expect(c[i].close).toBeGreaterThan(S)
    expect(c[at(1)].close).toBeLessThan(S - 0.1 * drawnAtr(c, at(1)))
    expect(c[at(2)].low).toBeLessThan(W)
    expect(c[9].low).toBe(L)
    expect(c[10].low).toBeGreaterThan(L)
    expect(L).toBeGreaterThan(S2)
    const b6 = c[at(6)]
    expect(b6.high).toBeGreaterThanOrEqual(S)
    expect(b6.close).toBeGreaterThan(S)
    const b8 = c[at(8)]
    expect(b8.close).toBe(GREEN.levels.entry)
    expect(GREEN.levels.tp!).toBeLessThan(R)
  })
})
