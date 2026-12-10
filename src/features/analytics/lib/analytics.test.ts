import { describe, expect, it } from 'vitest'
import { type Position } from '@/features/trades/data/types'
import {
  balanceHistory,
  computeAdvancedStats,
  dailyDrawdowns,
  tradePoints,
} from './advanced'
import { closedInRange, rangeBounds, rangeLabel, rangeStart } from './range'
import {
  computeSessionStats,
  formatDuration,
  isSessionOpen,
  SESSIONS,
} from './sessions'

let id = 0
function trade(net: number, extra: Partial<Position> = {}): Position {
  return {
    account_login: 1,
    position_id: ++id,
    symbol: 'XAUUSD',
    side: 'buy',
    open_time: '2026-11-02T09:00:00Z',
    close_time: '2026-11-02T12:00:00Z',
    volume: 0.1,
    open_price: 2650,
    close_price: 2651,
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

describe('tradePoints', () => {
  it('counts MT5 points, reversed for sells', () => {
    expect(tradePoints(trade(1))).toBe(100)
    expect(tradePoints(trade(1, { side: 'sell' }))).toBe(-100)
    expect(tradePoints(trade(1, { digits: null }))).toBeNull()
  })
})

describe('balanceHistory', () => {
  it('works back the start balance and ignores deposits in drawdown', () => {
    const a = trade(100, { close_time: '2026-11-01T00:00:00Z' })
    const b = trade(-220, { close_time: '2026-11-03T00:00:00Z' })
    const c = trade(50, { close_time: '2026-11-05T00:00:00Z' })
    // start 1000 → +100 = 1100 (peak) → deposit 500 (peak 1600) → -220 = 1380 → +50 = 1430
    const h = balanceHistory(
      [a, b, c],
      [{ time: '2026-11-02T00:00:00Z', amount: 500 }],
      1430
    )
    expect(h.around.get(a.position_id)).toEqual({ before: 1000, after: 1100 })
    expect(h.maxDdMoney).toBeCloseTo(-220)
    expect(h.maxDdPct).toBeCloseTo((-220 / 1600) * 100)
    expect(h.points.map((p) => p.balance)).toEqual([1000, 1100, 1380, 1430])
  })

  it('starts the peak at the range start', () => {
    const a = trade(-500, { close_time: '2026-10-01T00:00:00Z' })
    const b = trade(-100, { close_time: '2026-11-03T00:00:00Z' })
    const h = balanceHistory(
      [a, b],
      [],
      1400,
      Date.parse('2026-11-01T00:00:00Z')
    )
    expect(h.maxDdMoney).toBeCloseTo(-100)
    expect(h.maxDdPct).toBeCloseTo(-100 / 15)
  })
})

describe('computeAdvancedStats', () => {
  it('matches hand-computed values', () => {
    const ts = [
      trade(100, { close_time: '2026-11-01T00:00:00Z' }),
      trade(-50, {
        close_time: '2026-11-02T00:00:00Z',
        side: 'sell',
        close_price: 2649,
      }),
      trade(100, { close_time: '2026-11-03T00:00:00Z' }),
    ]
    const h = balanceHistory(ts, [], 1150)
    const s = computeAdvancedStats(ts, h.around)
    expect(s.trades).toBe(3)
    expect(s.longs).toEqual({ won: 2, total: 2 })
    expect(s.shorts).toEqual({ won: 0, total: 1 })
    expect(s.points).toBe(300)
    expect(s.profitFactor).toBe(4)
    expect(s.bestMoney?.value).toBe(100)
    expect(s.worstMoney?.value).toBe(-50)
    // opens at 2026-11-02T09:00Z by default; closes on Nov 1, 2 and 3 at 00:00Z
    expect(s.avgDurationMs).toBe(((-33 - 9 + 15) / 3) * 3600_000)
    // HPRs: 1100/1000, 1050/1100, 1150/1050
    const hprs = [1.1, 1050 / 1100, 1150 / 1050]
    expect(s.ahpr).toBeCloseTo(((hprs[0] + hprs[1] + hprs[2]) / 3 - 1) * 100)
    expect(s.ghpr).toBeCloseTo((Math.cbrt(1.15) - 1) * 100)
    // W L W: 3 runs, N=3, P=4 → Z = (3*2.5-4)/sqrt(4*1/2)
    expect(s.zScore).toBeCloseTo(3.5 / Math.SQRT2)
  })
})

describe('range', () => {
  it('starts months at midnight Thai time', () => {
    const now = new Date('2026-12-08T21:00:00Z') // 9 Dec 04:00 in Bangkok
    expect(new Date(rangeStart('month', now)!).toISOString()).toBe(
      '2026-11-30T17:00:00.000Z'
    )
    expect(rangeStart('all', now)).toBeNull()
    const ps = [
      trade(1, { close_time: '2026-11-30T16:59:00Z' }),
      trade(1, { close_time: '2026-11-30T17:00:00Z' }),
      trade(1, { status: 'open', close_time: null }),
    ]
    expect(closedInRange(ps, 'month', now)).toHaveLength(1)
  })
})

describe('custom range', () => {
  it('covers whole Thai days, both ends included', () => {
    const days = { from: '2026-12-01', to: '2026-12-03' }
    const b = rangeBounds('custom', new Date(), days)
    expect(new Date(b.start!).toISOString()).toBe('2026-11-30T17:00:00.000Z')
    expect(new Date(b.end!).toISOString()).toBe('2026-12-03T17:00:00.000Z')
    const ps = [
      trade(1, { close_time: '2026-11-30T16:59:00Z' }), // 30 Nov 23:59 Thai
      trade(1, { close_time: '2026-11-30T17:00:00Z' }), // 1 Dec 00:00
      trade(1, { close_time: '2026-12-03T16:59:00Z' }), // 3 Dec 23:59
      trade(1, { close_time: '2026-12-03T17:00:00Z' }), // 4 Dec 00:00
    ]
    expect(closedInRange(ps, 'custom', new Date(), days)).toHaveLength(2)
    expect(rangeLabel('custom', { from: '2026-12-01' })).toContain('ปัจจุบัน')
  })

  it('stops the balance history at the range end', () => {
    const ps = [
      trade(100, { close_time: '2026-12-01T03:00:00Z' }),
      trade(50, { close_time: '2026-12-05T03:00:00Z' }),
    ]
    const { start, end } = rangeBounds('custom', new Date(), {
      from: '2026-12-01',
      to: '2026-12-02',
    })
    const h = balanceHistory(ps, [], 1150, start, end)
    expect(h.points.map((p) => p.balance)).toEqual([1000, 1100])
  })
})

describe('daily drawdown', () => {
  it('measures the dip below each day peak, from closed trades', () => {
    const ps = [
      // 1 Dec Thai from 1000: +50, -80, +10 → peak 1050, low 970 → -80
      trade(50, { close_time: '2026-12-01T02:00:00Z' }),
      trade(-80, { close_time: '2026-12-01T03:00:00Z' }),
      trade(10, { close_time: '2026-12-01T04:00:00Z' }),
      // 2 Dec Thai: only a win → 0
      trade(20, { close_time: '2026-12-02T02:00:00Z' }),
    ]
    const h = balanceHistory(ps, [], 1000)
    const days = dailyDrawdowns(ps, h.around)
    expect(days.map((d) => d.day)).toEqual(['2026-12-01', '2026-12-02'])
    expect(days[0].money).toBe(-80)
    expect(days[0].pct).toBeCloseTo((-80 / 1050) * 100)
    expect(days[1].money).toBe(0)
    const s = computeAdvancedStats(ps, h.around)
    expect(s.avgDailyDdMoney).toBe(-40)
    expect(s.maxDailyDd?.day).toBe('2026-12-01')
    expect(s.tradingDays).toBe(2)
  })
})

describe('sessions', () => {
  it('follows daylight saving', () => {
    const london = SESSIONS.find((s) => s.id === 'london')!
    // 07:30 UTC: 07:30 in London in winter (closed), 08:30 in summer (open)
    expect(isSessionOpen(london, new Date('2026-12-01T07:30:00Z'))).toBe(false)
    expect(isSessionOpen(london, new Date('2026-07-01T07:30:00Z'))).toBe(true)
  })

  it('counts a trade in every market open when it was opened', () => {
    // 13:30 UTC in December: London 13:30 and COMEX (New York 08:30) are open, US stocks not yet
    const t = trade(100, {
      open_time: '2026-12-01T13:30:00Z',
      close_time: '2026-12-01T15:30:00Z',
    })
    const loss = trade(-40, {
      open_time: '2026-12-01T01:00:00Z',
      symbol: 'EURUSD',
    })
    const stats = computeSessionStats([t, loss])
    const by = Object.fromEntries(stats.map((s) => [s.session.id, s]))
    expect(by.london.trades).toBe(1)
    expect(by.comex.trades).toBe(1)
    expect(by.comex.winRate).toBe(100)
    expect(by.usa.trades).toBe(0)
    expect(by.japan.trades).toBe(1) // 10:00 in Tokyo
    expect(by.japan.avgLoss).toBe(-40)
    expect(by.japan.grossLoss).toBe(-40)
    expect(by.japan.grossProfit).toBe(0)
    expect(by.london.grossProfit).toBe(100)
    expect(by.japan.bestSymbol).toBe('EURUSD')
    expect(by.london.avgDurationMs).toBe(2 * 3600_000)
  })

  it('formats durations', () => {
    expect(formatDuration((11 * 60 + 21) * 60 * 1000)).toBe('11h 21m')
    expect(formatDuration(null)).toBe('—')
  })
})
