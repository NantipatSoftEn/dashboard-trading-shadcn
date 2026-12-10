import {
  isMarketOpen,
  MARKETS,
  type Market,
} from '@/features/market-hours/lib/markets'
import { type Position } from '@/features/trades/data/types'

/** Sessions are the markets on the market hours page, so both always agree. */
export const SESSIONS = MARKETS
export type MarketSession = Market

/** Is the market open at this instant? (weekdays, local opening hours) */
export const isSessionOpen = isMarketOpen

export type SessionStats = {
  session: MarketSession
  trades: number
  /** % of trades with net profit > 0 */
  winRate: number | null
  netProfit: number
  /** Sum of winning trades' net profit (0 or positive) */
  grossProfit: number
  /** Sum of losing trades' net profit (0 or negative) */
  grossLoss: number
  wins: number
  losses: number
  avgWin: number | null
  avgLoss: number | null
  avgDurationMs: number | null
  /** Symbol with the highest net profit in this session */
  bestSymbol: string | null
}

/**
 * Per-market results of closed trades. A trade belongs to every market that was open
 * when it was opened, so trades in overlapping hours count more than once.
 */
export function computeSessionStats(closed: Position[]): SessionStats[] {
  return SESSIONS.map((session) => {
    const ps = closed.filter(
      (p) => p.open_time && isSessionOpen(session, new Date(p.open_time))
    )
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
    const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null)
    const wins = ps.filter((p) => p.net_profit > 0).map((p) => p.net_profit)
    const losses = ps.filter((p) => p.net_profit < 0).map((p) => p.net_profit)
    const bySymbol = new Map<string, number>()
    for (const p of ps) {
      const s = p.symbol ?? '—'
      bySymbol.set(s, (bySymbol.get(s) ?? 0) + p.net_profit)
    }
    let bestSymbol: string | null = null
    let bestNet = -Infinity
    for (const [s, net] of bySymbol) {
      if (net > bestNet) {
        bestNet = net
        bestSymbol = s
      }
    }
    return {
      session,
      trades: ps.length,
      winRate: ps.length ? (wins.length / ps.length) * 100 : null,
      netProfit: sum(ps.map((p) => p.net_profit)),
      grossProfit: sum(wins),
      grossLoss: sum(losses),
      wins: wins.length,
      losses: losses.length,
      avgWin: mean(wins),
      avgLoss: mean(losses),
      avgDurationMs: mean(
        ps
          .filter((p) => p.close_time)
          .map((p) => Date.parse(p.close_time!) - Date.parse(p.open_time!))
      ),
      bestSymbol,
    }
  })
}

/** 11h 21m / 3d 4h / 45m */
export function formatDuration(ms: number | null) {
  if (ms === null) return '—'
  const totalMin = Math.round(ms / 60000)
  const d = Math.floor(totalMin / 1440)
  const h = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}
