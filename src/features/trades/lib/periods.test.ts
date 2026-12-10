import { describe, expect, it } from 'vitest'
import { type Position } from '../data/types'
import { averageProfitPerPeriod, weekKey } from './periods'

function trade(net: number, close: string, extra: Partial<Position> = {}) {
  return {
    account_login: 1,
    position_id: Math.random(),
    symbol: 'XAUUSD',
    side: 'buy',
    open_time: null,
    close_time: close,
    volume: 0.1,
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
  } as Position
}

describe('weekKey', () => {
  it('returns the Monday of the week', () => {
    expect(weekKey('2026-12-10')).toBe('2026-12-07') // Thursday
    expect(weekKey('2026-12-07')).toBe('2026-12-07') // Monday
    expect(weekKey('2026-12-13')).toBe('2026-12-07') // Sunday
    expect(weekKey('2027-01-01')).toBe('2026-12-28')
  })
})

describe('averageProfitPerPeriod', () => {
  it('averages over periods that had trades, in Thai days', () => {
    const [day, week, month] = averageProfitPerPeriod([
      trade(100, '2026-12-07T03:00:00Z'), // Mon 7 Dec
      trade(-40, '2026-12-07T05:00:00Z'), // Mon 7 Dec
      trade(30, '2026-12-08T18:00:00Z'), // Wed 9 Dec 01:00 Thai
      trade(-50, '2026-11-30T03:00:00Z'), // Mon 30 Nov
      trade(999, '2026-12-08T03:00:00Z', { status: 'open' }),
    ])
    // days: +60, +30, -50
    expect(day).toMatchObject({ periods: 3, green: 2, best: 60, worst: -50 })
    expect(day.average).toBeCloseTo(40 / 3)
    // weeks: 7 Dec +90, 30 Nov -50
    expect(week).toMatchObject({
      periods: 2,
      average: 20,
      best: 90,
      worst: -50,
    })
    // months: Dec +90, Nov -50
    expect(month).toMatchObject({ periods: 2, average: 20, green: 1 })
  })

  it('has no average without closed trades', () => {
    const [day] = averageProfitPerPeriod([])
    expect(day).toMatchObject({ periods: 0, average: null, best: null })
  })
})
