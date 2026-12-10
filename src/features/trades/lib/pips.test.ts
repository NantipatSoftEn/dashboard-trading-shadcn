import { describe, expect, it } from 'vitest'
import { type Position } from '../data/types'
import {
  formatPipFilter,
  matchesPipFilter,
  parsePipFilter,
  pipWinLevels,
  tradePoints,
} from './pips'

/** A gold trade that moved `dollars` in price (2 digits: $1 = 100 points). */
function gold(dollars: number, extra: Partial<Position> = {}): Position {
  return {
    account_login: 1,
    position_id: Math.random(),
    symbol: 'XAUUSD',
    side: 'buy',
    open_time: null,
    close_time: null,
    volume: 0.1,
    open_price: 2650,
    close_price: 2650 + dollars,
    sl: null,
    tp: null,
    profit: 0,
    commission: 0,
    swap: 0,
    fee: 0,
    net_profit: 0,
    status: 'closed',
    planned_rr: null,
    r_multiple: null,
    magic: null,
    comment: null,
    deal_count: 2,
    digits: 2,
    ...extra,
  }
}

describe('tradePoints', () => {
  it('reads a $15 gold move as 1500 pips, signed by side', () => {
    expect(tradePoints(gold(15))).toBe(1500)
    expect(tradePoints(gold(15, { side: 'sell' }))).toBe(-1500)
    expect(tradePoints(gold(15, { close_price: null }))).toBeNull()
  })
})

describe('pip filter', () => {
  it('round-trips through the URL and rejects junk', () => {
    expect(
      parsePipFilter(formatPipFilter({ side: 'loss', min: 1500 }))
    ).toEqual({ side: 'loss', min: 1500 })
    expect(parsePipFilter('lose:10')).toBeNull()
    expect(parsePipFilter(undefined)).toBeNull()
  })

  it('keeps wins, losses or both past the threshold', () => {
    const win = { side: 'win', min: 1500 } as const
    const loss = { side: 'loss', min: 1500 } as const
    const any = { side: 'any', min: 1500 } as const
    expect(matchesPipFilter(gold(15), win)).toBe(true)
    expect(matchesPipFilter(gold(14.99), win)).toBe(false)
    expect(matchesPipFilter(gold(-20), win)).toBe(false)
    expect(matchesPipFilter(gold(-20), loss)).toBe(true)
    expect(matchesPipFilter(gold(-10), loss)).toBe(false)
    expect(matchesPipFilter(gold(20), any)).toBe(true)
    expect(matchesPipFilter(gold(-20), any)).toBe(true)
    expect(matchesPipFilter(gold(5), any)).toBe(false)
    expect(matchesPipFilter(gold(20, { close_price: null }), any)).toBe(false)
  })
})

describe('pipWinLevels', () => {
  it('counts closed winners cumulatively as a share of closed trades', () => {
    const levels = pipWinLevels(
      [gold(12), gold(30), gold(80), gold(-60), gold(90, { status: 'open' })],
      [1000, 2500, 3000, 5000, 7000]
    )
    expect(levels.map((l) => l.count)).toEqual([3, 2, 2, 1, 1])
    expect(levels[0].pct).toBe(75)
    expect(pipWinLevels([])[0].pct).toBeNull()
  })
})
