import { describe, expect, it } from 'vitest'
import { type Position } from '../data/types'
import { computeTradeStats } from './stats'

function trade(net: number, extra: Partial<Position> = {}): Position {
  return {
    account_login: 1,
    position_id: Math.random(),
    symbol: 'XAUUSD',
    side: 'buy',
    open_time: null,
    close_time: null,
    volume: 0.14,
    open_price: null,
    close_price: null,
    sl: null,
    tp: null,
    profit: net,
    commission: 0,
    swap: 0,
    fee: 0,
    net_profit: net,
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

describe('computeTradeStats', () => {
  it('computes the panel numbers from closed trades', () => {
    const s = computeTradeStats([
      trade(100),
      trade(56.16),
      trade(-70),
      trade(-63.68),
      trade(999, { status: 'open' }),
    ])
    expect(s.trades).toBe(4)
    expect(s.winRate).toBe(50)
    expect(s.avgProfit).toBeCloseTo(78.08)
    expect(s.avgLoss).toBeCloseTo(-66.84)
    expect(s.lots).toBeCloseTo(0.56)
    expect(s.avgRrr).toBeCloseTo(1.168, 3)
    expect(s.expectancy).toBeCloseTo(5.62)
    expect(s.profitFactor).toBeCloseTo(1.168, 3)
    expect(s.netProfit).toBeCloseTo(22.48)
    expect(s.sharpe).toBeGreaterThan(0)
  })

  it('counts break-even trades but not as wins or losses', () => {
    const s = computeTradeStats([trade(10), trade(0)])
    expect(s.trades).toBe(2)
    expect(s.winRate).toBe(50)
    expect(s.losses).toBe(0)
    expect(s.avgLoss).toBeNull()
    expect(s.profitFactor).toBeNull()
    expect(s.avgRrr).toBeNull()
  })

  it('returns empty values with no trades', () => {
    const s = computeTradeStats([])
    expect(s.trades).toBe(0)
    expect(s.winRate).toBeNull()
    expect(s.sharpe).toBeNull()
    expect(s.expectancy).toBeNull()
  })
})
