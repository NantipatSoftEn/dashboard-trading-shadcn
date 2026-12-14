import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import { paEvents, paSides, paStats, spread } from './pa-reversals'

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
const ANY = { bodyAtr: 0, lookahead: 3 }

// Red then green closing above the red's High: a Buy PA at index 1
const buyPair = [bar(0, 110, 112, 99, 100), bar(1, 101, 115, 100, 114)]

describe('paSides', () => {
  it('finds Buy and Sell pairs', () => {
    const c = [
      ...buyPair,
      // Green then red closing below the green's Low: Sell at 3
      bar(2, 114, 120, 113, 119),
      bar(3, 119, 119, 105, 106),
    ]
    expect(paSides(c, 0)).toEqual([0, 1, 0, -1])
  })

  it('needs the green to close above the red High', () => {
    const c = [bar(0, 110, 112, 99, 100), bar(1, 101, 112, 100, 111)]
    expect(paSides(c, 0)).toEqual([0, 0])
  })

  it('needs both bodies of at least k ATR', () => {
    // Bodies 10 and 13, ranges 13 and 15: ATR ≈ 14
    expect(paSides(buyPair, 0.5)[1]).toBe(1)
    expect(paSides(buyPair, 1)[1]).toBe(0)
  })
})

describe('paEvents', () => {
  it('counts a touch of P within the window as destroyed, run before it', () => {
    const c = [
      ...buyPair,
      bar(2, 114, 120, 112, 118), // +6 from 114
      bar(3, 118, 125, 100.5, 102), // touches P = 101: left out of the run
      bar(4, 102, 104, 98, 99), // under L = 99
    ]
    const [e] = paEvents(c, POINT, ANY)
    expect(e.buy).toBe(true)
    expect(e.p).toBe(101)
    expect(e.l).toBe(99)
    expect(e.destroyed).toBe(true)
    expect(e.touchIdx).toBe(3)
    expect(e.run).toBeCloseTo(600)
    expect(e.runIdx).toBe(2)
    expect(e.brokeL).toBe(true)
    expect(e.pending).toBe(false)
  })

  it('is a success when the window ends without touching P', () => {
    const c = [
      ...buyPair,
      bar(2, 114, 120, 110, 118),
      bar(3, 118, 130, 115, 129),
      bar(4, 129, 131, 120, 121),
      bar(5, 121, 150, 90, 95), // after the 3-bar window
    ]
    const [e] = paEvents(c, POINT, ANY)
    expect(e.destroyed).toBe(false)
    expect(e.pending).toBe(false)
    expect(e.run).toBeCloseTo(1700) // 131 − 114
    expect(e.brokeL).toBe(false)
  })

  it('is pending while the window is open', () => {
    const c = [...buyPair, bar(2, 114, 120, 110, 118)]
    const [e] = paEvents(c, POINT, ANY)
    expect(e.pending).toBe(true)
    expect(e.run2).toBeNull()
  })

  it('measures run 2 up to the next opposite PA, ignoring P', () => {
    const c = [
      ...buyPair,
      bar(2, 114, 116, 100, 115), // touches P
      bar(3, 115, 140, 114, 139), // green
      bar(4, 139, 139, 108, 110), // red below its Low: Sell PA
      bar(5, 110, 112, 80, 85),
    ]
    const ev = paEvents(c, POINT, ANY)
    const buy = ev.find((e) => e.buy)!
    expect(buy.destroyed).toBe(true)
    expect(buy.run).toBe(0)
    expect(buy.nextIdx).toBe(4)
    expect(buy.run2).toBeCloseTo(2600) // 140 − 114
    expect(buy.run2Idx).toBe(3)
    expect(buy.bars2).toBe(3)
    const sell = ev.find((e) => !e.buy)!
    expect(sell.p).toBe(139)
    expect(sell.l).toBe(140)
  })
})

describe('summaries', () => {
  it('spread gives avg and median', () => {
    expect(spread([1, 3, 10])).toEqual({ n: 3, avg: 14 / 3, median: 3 })
    expect(spread([1, 3])).toMatchObject({ median: 2 })
    expect(spread([])).toEqual({ n: 0, avg: null, median: null })
  })

  it('leaves pending PAs out of the %', () => {
    const c = [
      ...buyPair,
      bar(2, 114, 120, 100, 118), // destroyed
      bar(3, 118, 119, 109, 110),
      bar(4, 110, 116, 109, 115), // Buy PA again (closes above 119? no)
    ]
    const s = paStats(c, POINT, ANY)
    expect(s.buy.count).toBe(1)
    expect(s.buy.destroyedPct).toBe(100)
    expect(s.sell.count).toBe(0)
    expect(s.all.successPct).toBe(0)
  })

  it('filters PAs by time', () => {
    const s = paStats([...buyPair], POINT, ANY, T0 + 2 * DAY)
    expect(s.events).toEqual([])
  })
})
