import { type Position } from '@/features/trades/data/types'

export type MarketSession = {
  id: 'sydney' | 'tokyo' | 'london' | 'newyork'
  name: string
  timeZone: string
  /** Country code shown in the badge */
  code: string
}

/** Markets in the order they open each day. Each is open 08:00–17:00 local time (DST follows the city). */
export const SESSIONS: MarketSession[] = [
  { id: 'sydney', name: 'Sydney', timeZone: 'Australia/Sydney', code: 'AU' },
  { id: 'tokyo', name: 'Tokyo', timeZone: 'Asia/Tokyo', code: 'JP' },
  { id: 'london', name: 'London', timeZone: 'Europe/London', code: 'GB' },
  { id: 'newyork', name: 'New York', timeZone: 'America/New_York', code: 'US' },
]

export const OPEN_HOUR = 8
export const CLOSE_HOUR = 17

const hourFormats = new Map<string, Intl.DateTimeFormat>()
function localHour(time: Date, timeZone: string) {
  let fmt = hourFormats.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    })
    hourFormats.set(timeZone, fmt)
  }
  return Number(fmt.format(time))
}

/** Is the market open at this instant? */
export function isSessionOpen(session: MarketSession, time: Date) {
  const h = localHour(time, session.timeZone)
  return h >= OPEN_HOUR && h < CLOSE_HOUR
}

export type SessionStats = {
  session: MarketSession
  trades: number
  /** % of trades with net profit > 0 */
  winRate: number | null
  netProfit: number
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
