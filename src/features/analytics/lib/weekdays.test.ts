import { describe, expect, it } from 'vitest'
import { type Position } from '@/features/trades/data/types'
import {
  computeWeekdayStats,
  tradeWeekday,
  weekdayHighlights,
} from './weekdays'

const trade = (open: string, net: number) =>
  ({ open_time: open, close_time: open, net_profit: net }) as Position

describe('tradeWeekday', () => {
  it('uses Thai time', () => {
    // Mon 2026-12-14 20:00 UTC = Tue 03:00 Thai
    expect(tradeWeekday('2026-12-14T20:00:00Z')).toBe(2)
    expect(tradeWeekday('2026-12-14T01:00:00Z')).toBe(1)
  })
  it('folds early Saturday into Friday, drops weekend', () => {
    expect(tradeWeekday('2026-12-18T20:00:00Z')).toBe(5) // Sat 03:00 Thai
    expect(tradeWeekday('2026-12-19T00:00:00Z')).toBeNull() // Sat 07:00 Thai
    expect(tradeWeekday('2026-12-20T05:00:00Z')).toBeNull() // Sunday
  })
})

describe('weekday stats', () => {
  const mon = '2026-12-14T03:00:00Z'
  const tue = '2026-12-15T03:00:00Z'
  const wed = '2026-12-16T03:00:00Z'
  const data = [
    ...[10, 10, 10, 10, -5].map((n) => trade(mon, n)), // 80%, +35
    ...[50, 50].map((n) => trade(tue, n)), // 100% but 2 trades, +100
    ...[20, -30, -30, 20, 20].map((n) => trade(wed, n)), // 60%, 0
  ]
  const stats = computeWeekdayStats(data)
  it('sums per day', () => {
    expect(stats[0]).toMatchObject({
      trades: 5,
      wins: 4,
      losses: 1,
      winRate: 80,
      netProfit: 35,
      grossProfit: 40,
      grossLoss: -5,
      avgPerTrade: 7,
    })
    expect(stats[3].trades).toBe(0)
  })
  it('picks highlights, ignoring small samples for win rate', () => {
    const h = weekdayHighlights(stats)
    expect(h.bestWinRate?.day.id).toBe(1)
    expect(h.mostProfit?.day.id).toBe(2)
    expect(h.worst?.day.id).toBe(3)
    expect(h.losing).toBe(false)
  })
  it('flags a losing day', () => {
    const h = weekdayHighlights(computeWeekdayStats([trade(wed, -10)]))
    expect(h.worst?.day.id).toBe(3)
    expect(h.losing).toBe(true)
    expect(h.bestWinRate).toBeNull()
  })
})
