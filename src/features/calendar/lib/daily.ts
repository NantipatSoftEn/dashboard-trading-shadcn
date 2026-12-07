import { type Position } from '@/features/trades/data/types'

/** Calendar days are Thai days: a trade belongs to the day it closed, Bangkok time. */
const TIME_ZONE = 'Asia/Bangkok'

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** ISO timestamp → 'YYYY-MM-DD' in Thai time. */
export function toDayKey(iso: string): string {
  return dayKeyFormat.format(new Date(iso))
}

/** Today's 'YYYY-MM-DD' in Thai time. */
export function todayKey(now: Date = new Date()): string {
  return dayKeyFormat.format(now)
}

export type DayStats = {
  /** 'YYYY-MM-DD' */
  key: string
  net: number
  trades: number
  wins: number
  losses: number
  /** Sum of r_multiple over trades that have one */
  totalR: number
  /** How many trades had an r_multiple */
  rCount: number
  positions: Position[]
}

function emptyStats(key: string): DayStats {
  return {
    key,
    net: 0,
    trades: 0,
    wins: 0,
    losses: 0,
    totalR: 0,
    rCount: 0,
    positions: [],
  }
}

function addPosition(stats: DayStats, p: Position) {
  stats.net += p.net_profit
  stats.trades += 1
  if (p.net_profit > 0) stats.wins += 1
  else if (p.net_profit < 0) stats.losses += 1
  if (p.r_multiple !== null) {
    stats.totalR += p.r_multiple
    stats.rCount += 1
  }
  stats.positions.push(p)
}

/**
 * Group trades by the Thai day they closed. Open trades (no close time) are left out;
 * a partly closed trade counts on the day of its latest close.
 */
export function groupByDay(positions: Position[]): Map<string, DayStats> {
  const days = new Map<string, DayStats>()
  for (const p of positions) {
    if (!p.close_time || p.status === 'open') continue
    const key = toDayKey(p.close_time)
    let stats = days.get(key)
    if (!stats) {
      stats = emptyStats(key)
      days.set(key, stats)
    }
    addPosition(stats, p)
  }
  for (const stats of days.values()) {
    stats.positions.sort((a, b) =>
      (a.close_time ?? '').localeCompare(b.close_time ?? '')
    )
  }
  return days
}

/** Sum several days into one total (for a week or a month). */
export function sumDays(days: (DayStats | undefined)[], key = ''): DayStats {
  const total = emptyStats(key)
  for (const d of days) {
    if (!d) continue
    total.net += d.net
    total.trades += d.trades
    total.wins += d.wins
    total.losses += d.losses
    total.totalR += d.totalR
    total.rCount += d.rCount
    total.positions.push(...d.positions)
  }
  return total
}

export type Month = { year: number; month: number } // month: 1-12

export function monthOfKey(key: string): Month {
  return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) }
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const index = year * 12 + (month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function monthKey({ year, month }: Month): string {
  return `${year}-${pad(month)}`
}

export type CalendarCell = {
  key: string
  day: number
  inMonth: boolean
  weekend: boolean
}

/**
 * Weeks (Monday first) covering the month, 7 cells each, padded with days
 * from the months around it.
 */
export function monthWeeks({ year, month }: Month): CalendarCell[][] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const lead = (first.getUTCDay() + 6) % 7 // days before the 1st, Monday = 0
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const weekCount = Math.ceil((lead + daysInMonth) / 7)
  const weeks: CalendarCell[][] = []
  for (let w = 0; w < weekCount; w++) {
    const week: CalendarCell[] = []
    for (let i = 0; i < 7; i++) {
      const date = new Date(Date.UTC(year, month - 1, 1 - lead + w * 7 + i))
      week.push({
        key: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month - 1,
        weekend: i >= 5,
      })
    }
    weeks.push(week)
  }
  return weeks
}

/**
 * The month to open on: this month if it has trades, otherwise the latest
 * month that does, otherwise this month.
 */
export function initialMonth(
  days: Map<string, DayStats>,
  today: string
): Month {
  const current = monthOfKey(today)
  const prefix = monthKey(current)
  let latest: string | null = null
  for (const key of days.keys()) {
    if (key.startsWith(prefix)) return current
    if (latest === null || key > latest) latest = key
  }
  return latest ? monthOfKey(latest) : current
}
