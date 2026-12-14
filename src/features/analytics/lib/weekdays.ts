import { type Position } from '@/features/trades/data/types'

export const WEEKDAYS = [
  { id: 1, name: 'จันทร์', short: 'จ' },
  { id: 2, name: 'อังคาร', short: 'อ' },
  { id: 3, name: 'พุธ', short: 'พ' },
  { id: 4, name: 'พฤหัสบดี', short: 'พฤ' },
  { id: 5, name: 'ศุกร์', short: 'ศ' },
] as const
export type Weekday = (typeof WEEKDAYS)[number]

/** A day needs this many trades to be the "best win rate" day. */
export const MIN_TRADES_FOR_WIN_RATE = 5

const THAI_OFFSET_MS = 7 * 3600_000

/**
 * Trading weekday (1 = Monday ... 5 = Friday) of a trade, from its open time in Thai time.
 * Saturday 00:00-04:59 Thai time is still Friday's US session, so it counts as Friday.
 * Sunday (and later Saturday) gives null.
 */
export function tradeWeekday(openTime: string): number | null {
  const t = new Date(Date.parse(openTime) + THAI_OFFSET_MS)
  const day = t.getUTCDay()
  if (day >= 1 && day <= 5) return day
  if (day === 6 && t.getUTCHours() < 5) return 5
  return null
}

export type WeekdayStats = {
  day: Weekday
  trades: number
  wins: number
  losses: number
  /** % of trades with net profit > 0 */
  winRate: number | null
  netProfit: number
  /** Sum of winning trades (0 or positive) */
  grossProfit: number
  /** Sum of losing trades (0 or negative) */
  grossLoss: number
  avgPerTrade: number | null
}

/** Results of closed trades per weekday they were opened on (Thai time). */
export function computeWeekdayStats(closed: Position[]): WeekdayStats[] {
  return WEEKDAYS.map((day) => {
    const ps = closed.filter(
      (p) => p.open_time && tradeWeekday(p.open_time) === day.id
    )
    const nets = ps.map((p) => p.net_profit)
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
    const wins = nets.filter((n) => n > 0)
    const losses = nets.filter((n) => n < 0)
    const net = sum(nets)
    return {
      day,
      trades: ps.length,
      wins: wins.length,
      losses: losses.length,
      winRate: ps.length ? (wins.length / ps.length) * 100 : null,
      netProfit: net,
      grossProfit: sum(wins),
      grossLoss: sum(losses),
      avgPerTrade: ps.length ? net / ps.length : null,
    }
  })
}

export type WeekdayHighlights = {
  /** Highest win rate among days with enough trades; ties go to higher net */
  bestWinRate: WeekdayStats | null
  mostProfit: WeekdayStats | null
  /** Lowest net; `losing` false when no day's net is negative ("least profit") */
  worst: WeekdayStats | null
  losing: boolean
}

export function weekdayHighlights(stats: WeekdayStats[]): WeekdayHighlights {
  const traded = stats.filter((s) => s.trades > 0)
  const eligible = traded.filter((s) => s.trades >= MIN_TRADES_FOR_WIN_RATE)
  const bestWinRate =
    [...eligible].sort(
      (a, b) => b.winRate! - a.winRate! || b.netProfit - a.netProfit
    )[0] ?? null
  const byNet = [...traded].sort((a, b) => b.netProfit - a.netProfit)
  const worst = byNet[byNet.length - 1] ?? null
  return {
    bestWinRate,
    mostProfit: byNet[0] ?? null,
    worst,
    losing: worst !== null && worst.netProfit < 0,
  }
}
