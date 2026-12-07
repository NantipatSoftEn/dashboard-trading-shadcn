import { type Month } from './daily'

const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
})

/** +1.2K / -850 — short enough for a calendar cell on a phone. */
export function formatCompactMoney(value: number) {
  return compact.format(value)
}

const monthTitle = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
})

/** พฤศจิกายน 2026 */
export function formatMonth({ year, month }: Month) {
  return monthTitle.format(new Date(Date.UTC(year, month - 1, 1)))
}

const dayTitle = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** 'YYYY-MM-DD' → วันอังคารที่ 3 พฤศจิกายน 2026 */
export function formatDayKey(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return dayTitle.format(new Date(Date.UTC(y, m - 1, d)))
}

const time = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
})

/** 14:05 in Thai time */
export function formatTime(iso: string | null) {
  return iso ? time.format(new Date(iso)) : '—'
}

/** Light background for a winning / losing day. */
export function dayTone(net: number, trades: number) {
  if (!trades) return ''
  if (net > 0) return 'bg-emerald-500/10 dark:bg-emerald-500/15'
  if (net < 0) return 'bg-red-500/10 dark:bg-red-500/15'
  return 'bg-muted/50'
}
