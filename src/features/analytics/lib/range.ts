import { type Position } from '@/features/trades/data/types'

export const RANGES = ['all', '30d', 'month', 'year'] as const
export type Range = (typeof RANGES)[number]

export const rangeLabels: Record<Range, string> = {
  all: 'ทั้งหมด',
  '30d': '30 วัน',
  month: 'เดือนนี้',
  year: 'ปีนี้',
}

const bangkokParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** First instant (UTC ms) that the range covers, or null for all time. Months and years follow Thai time. */
export function rangeStart(range: Range, now = new Date()): number | null {
  if (range === 'all') return null
  if (range === '30d') return now.getTime() - 30 * 24 * 3600 * 1000
  const [y, m] = bangkokParts.format(now).split('-').map(Number)
  // Midnight in Bangkok (UTC+7, no DST) = 17:00 UTC the day before
  const startMonth = range === 'month' ? m : 1
  return Date.UTC(y, startMonth - 1, 1) - 7 * 3600 * 1000
}

/** Closed trades whose close time falls in the range. */
export function closedInRange(
  positions: Position[],
  range: Range,
  now = new Date()
): Position[] {
  const start = rangeStart(range, now)
  return positions.filter(
    (p) =>
      p.status === 'closed' &&
      p.close_time !== null &&
      (start === null || Date.parse(p.close_time) >= start)
  )
}
