export type ExerciseKind = 'walk' | 'run'

export const KIND_LABEL: Record<ExerciseKind, string> = {
  walk: 'เดิน',
  run: 'วิ่ง',
}

export type ExerciseSession = {
  id: string
  /** Thai day, 'YYYY-MM-DD' */
  day: string
  kind: ExerciseKind
  km: number
  seconds: number
  photoPath: string | null
  /** When it was recorded (ISO time); decides which goal it counts toward */
  createdAt: string
}

export type Totals = { km: number; seconds: number; count: number }

export function sumSessions(sessions: ExerciseSession[]): Totals {
  const total = { km: 0, seconds: 0, count: 0 }
  for (const s of sessions) {
    total.km += s.km
    total.seconds += s.seconds
    total.count += 1
  }
  // Distances have 2 decimals; drop floating point dust so goals compare right.
  total.km = Math.round(total.km * 100) / 100
  return total
}

export function groupByDay(
  sessions: ExerciseSession[]
): Map<string, ExerciseSession[]> {
  const days = new Map<string, ExerciseSession[]>()
  for (const s of sessions) {
    const list = days.get(s.day)
    if (list) list.push(s)
    else days.set(s.day, [s])
  }
  return days
}

/** The 7 day keys, Monday first, of the week that holds `day`. */
export function weekKeys(day: string): string[] {
  const date = new Date(`${day}T00:00:00Z`)
  const monday = date.getUTCDate() - ((date.getUTCDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), monday + i))
      .toISOString()
      .slice(0, 10)
  )
}

const kmFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function formatKm(km: number) {
  return kmFormat.format(km)
}

/** 3900 → "1 ชม. 5 นาที"; seconds only show under an hour. */
export function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const parts: string[] = []
  if (h) parts.push(`${kmFormat.format(h)} ชม.`)
  if (m) parts.push(`${m} นาที`)
  if (s && !h) parts.push(`${s} วิ`)
  return parts.join(' ') || '0 นาที'
}

/** 3900 → "1:05" (hours:minutes), short enough for a calendar cell. */
export function formatHm(seconds: number) {
  const minutes = Math.round(seconds / 60)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}
