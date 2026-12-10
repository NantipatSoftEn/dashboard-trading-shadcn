import { type Position } from '@/features/trades/data/types'

/** Preset ranges with a button; 'custom' is a from–to pair of Thai days. */
export const RANGES = ['all', '30d', 'month', 'year'] as const
export type Range = (typeof RANGES)[number] | 'custom'

/** Inclusive Thai days 'YYYY-MM-DD'; either end may be missing (open-ended). */
export type DayRange = { from?: string; to?: string }

export const rangeLabels: Record<Range, string> = {
  all: 'ทั้งหมด',
  '30d': '30 วัน',
  month: 'เดือนนี้',
  year: 'ปีนี้',
  custom: 'กำหนดเอง',
}

const bangkokParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const DAY_MS = 24 * 3600 * 1000

/** Midnight in Bangkok (UTC+7, no DST) of a 'YYYY-MM-DD' day, as UTC ms. */
export function thaiDayStart(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) - 7 * 3600 * 1000
}

/** UTC ms [start, end) that the range covers; null = open on that side. Months and years follow Thai time. */
export function rangeBounds(
  range: Range,
  now = new Date(),
  days: DayRange = {}
): { start: number | null; end: number | null } {
  if (range === 'custom') {
    return {
      start: days.from ? thaiDayStart(days.from) : null,
      end: days.to ? thaiDayStart(days.to) + DAY_MS : null,
    }
  }
  if (range === 'all') return { start: null, end: null }
  if (range === '30d') return { start: now.getTime() - 30 * DAY_MS, end: null }
  const [y, m] = bangkokParts.format(now).split('-').map(Number)
  const startMonth = range === 'month' ? m : 1
  return { start: Date.UTC(y, startMonth - 1, 1) - 7 * 3600 * 1000, end: null }
}

/** First instant (UTC ms) that the range covers, or null for all time. */
export function rangeStart(range: Range, now = new Date(), days?: DayRange) {
  return rangeBounds(range, now, days).start
}

/** Closed trades whose close time falls in the range. */
export function closedInRange(
  positions: Position[],
  range: Range,
  now = new Date(),
  days?: DayRange
): Position[] {
  const { start, end } = rangeBounds(range, now, days)
  return positions.filter((p) => {
    if (p.status !== 'closed' || p.close_time === null) return false
    const t = Date.parse(p.close_time)
    return (start === null || t >= start) && (end === null || t < end)
  })
}

const shortDay = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: '2-digit',
})

/** '1 ธ.ค. 69' for a 'YYYY-MM-DD' key */
export function formatDayShort(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return shortDay.format(new Date(Date.UTC(y, m - 1, d)))
}

/** Label of the range for headings, e.g. '1 ธ.ค. 69 – 10 ธ.ค. 69'. */
export function rangeLabel(range: Range, days: DayRange = {}) {
  if (range !== 'custom') return rangeLabels[range]
  const from = days.from ? formatDayShort(days.from) : 'เริ่มต้น'
  const to = days.to ? formatDayShort(days.to) : 'ปัจจุบัน'
  return days.from === days.to && days.from ? from : `${from} – ${to}`
}
