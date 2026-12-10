import { toDayKey } from '@/features/calendar/lib/daily'
import { type Position } from '../data/types'

export type PeriodKind = 'day' | 'week' | 'month'

export type PeriodAverage = {
  kind: PeriodKind
  /** Number of days / weeks / months that had at least one closed trade */
  periods: number
  /** Net profit ÷ periods; null when there are none */
  average: number | null
  /** Periods that ended in profit */
  green: number
  best: number | null
  worst: number | null
}

/** 'YYYY-MM-DD' of the Monday that starts the week of a day key. */
export function weekKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const sinceMonday = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - sinceMonday)
  return date.toISOString().slice(0, 10)
}

const keyOf: Record<PeriodKind, (dayKey: string) => string> = {
  day: (k) => k,
  week: weekKey,
  month: (k) => k.slice(0, 7),
}

/**
 * Average net profit per day, week (Monday first) and month, counting only the
 * periods that had a closed trade. Days are Thai days of the close time, like the
 * calendar; trades are the same closed ones as the Net P&L stat.
 */
export function averageProfitPerPeriod(positions: Position[]): PeriodAverage[] {
  const closed = positions.filter((p) => p.status === 'closed' && p.close_time)
  return (['day', 'week', 'month'] as const).map((kind) => {
    const totals = new Map<string, number>()
    for (const p of closed) {
      const key = keyOf[kind](toDayKey(p.close_time!))
      totals.set(key, (totals.get(key) ?? 0) + p.net_profit)
    }
    const values = [...totals.values()]
    const n = values.length
    return {
      kind,
      periods: n,
      average: n ? values.reduce((a, b) => a + b, 0) / n : null,
      green: values.filter((v) => v > 0).length,
      best: n ? Math.max(...values) : null,
      worst: n ? Math.min(...values) : null,
    }
  })
}
