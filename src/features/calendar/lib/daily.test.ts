import { describe, expect, it } from 'vitest'
import { type Position } from '@/features/trades/data/types'
import {
  groupByDay,
  initialMonth,
  monthWeeks,
  shiftMonth,
  sumDays,
  toDayKey,
} from './daily'

function trade(overrides: Partial<Position>): Position {
  return {
    account_login: 1,
    position_id: Math.floor(Math.random() * 1e9),
    symbol: 'XAUUSD',
    side: 'buy',
    open_time: '2026-11-03T01:00:00Z',
    close_time: '2026-11-03T02:00:00Z',
    volume: 0.1,
    open_price: 2650,
    close_price: 2655,
    sl: 2645,
    tp: 2660,
    profit: 0,
    commission: 0,
    swap: 0,
    fee: 0,
    net_profit: 0,
    status: 'closed',
    planned_rr: 2,
    r_multiple: null,
    magic: null,
    comment: null,
    deal_count: 2,
    digits: 2,
    ...overrides,
  }
}

describe('toDayKey', () => {
  it('uses Thai time, so the day changes at 17:00 UTC', () => {
    expect(toDayKey('2026-11-03T16:59:59Z')).toBe('2026-11-03')
    expect(toDayKey('2026-11-03T17:00:00Z')).toBe('2026-11-04')
  })
})

describe('groupByDay', () => {
  it('sums net profit, wins, losses and R per Thai day', () => {
    const days = groupByDay([
      trade({
        close_time: '2026-11-03T02:00:00Z',
        net_profit: 500,
        r_multiple: 1,
      }),
      trade({
        close_time: '2026-11-03T10:00:00Z',
        net_profit: -200,
        r_multiple: -1,
      }),
      trade({ close_time: '2026-11-03T18:00:00Z', net_profit: 100 }),
    ])
    const nov3 = days.get('2026-11-03')!
    expect(nov3.net).toBe(300)
    expect(nov3.trades).toBe(2)
    expect(nov3.wins).toBe(1)
    expect(nov3.losses).toBe(1)
    expect(nov3.totalR).toBe(0)
    expect(nov3.rCount).toBe(2)
    expect(days.get('2026-11-04')!.net).toBe(100)
  })

  it('leaves out open trades', () => {
    const days = groupByDay([
      trade({ close_time: null, status: 'open', net_profit: 0 }),
    ])
    expect(days.size).toBe(0)
  })

  it('adds days together for a week total', () => {
    const days = groupByDay([
      trade({ close_time: '2026-11-03T02:00:00Z', net_profit: 500 }),
      trade({ close_time: '2026-11-05T02:00:00Z', net_profit: -150 }),
    ])
    const week = sumDays([
      days.get('2026-11-03'),
      undefined,
      days.get('2026-11-05'),
    ])
    expect(week.net).toBe(350)
    expect(week.trades).toBe(2)
  })
})

describe('monthWeeks', () => {
  it('starts weeks on Monday and pads with nearby months', () => {
    // 1 Nov 2026 is a Sunday
    const weeks = monthWeeks({ year: 2026, month: 11 })
    expect(weeks[0][0].key).toBe('2026-10-26')
    expect(weeks[0][6]).toMatchObject({
      key: '2026-11-01',
      inMonth: true,
      weekend: true,
    })
    expect(weeks[weeks.length - 1][6].key).toBe('2026-12-06')
    expect(weeks).toHaveLength(6)
    expect(weeks.flat().filter((c) => c.inMonth)).toHaveLength(30)
  })
})

describe('shiftMonth', () => {
  it('crosses year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({
      year: 2027,
      month: 1,
    })
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({
      year: 2025,
      month: 12,
    })
  })
})

describe('initialMonth', () => {
  const days = groupByDay([
    trade({ close_time: '2026-09-10T02:00:00Z' }),
    trade({ close_time: '2026-11-06T02:00:00Z' }),
  ])

  it('opens on the latest month with trades when this month has none', () => {
    expect(initialMonth(days, '2026-12-08')).toEqual({ year: 2026, month: 11 })
  })

  it('opens on this month when it has trades', () => {
    expect(initialMonth(days, '2026-09-20')).toEqual({ year: 2026, month: 9 })
  })
})
