import { THAI_TZ } from './markets'

export const thaiTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: THAI_TZ,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export const thaiDate = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const thaiDay = new Intl.DateTimeFormat('en-CA', { timeZone: THAI_TZ })
const thaiWeekday = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  weekday: 'short',
})

/** '' when `time` is on the same Thai date as `now`, else "พรุ่งนี้" or a weekday like "จ." */
export function thaiDayLabel(time: Date, now: Date) {
  const a = thaiDay.format(time)
  if (a === thaiDay.format(now)) return ''
  if (a === thaiDay.format(new Date(now.getTime() + 86_400_000)))
    return 'พรุ่งนี้'
  return thaiWeekday.format(time)
}

const localFormats = new Map<string, Intl.DateTimeFormat>()
/** "16:05 อ." – the clock in a market's city. */
export function localTime(time: Date, timeZone: string) {
  let fmt = localFormats.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('th-TH', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    localFormats.set(timeZone, fmt)
  }
  return fmt.format(time)
}
