import { describe, expect, it } from 'vitest'
import {
  type Goal,
  goalProgress,
  reachedDay,
  sessionKcal,
  sessionsOfGoal,
  sumKcal,
} from './calories'
import { emptyDraft, parseDraft } from './draft'
import { readCaptureDay } from './exif'
import {
  type ExerciseSession,
  formatDuration,
  formatHm,
  sumSessions,
  weekKeys,
} from './sessions'

const TODAY = '2027-01-02'

/** A minimal EXIF block holding only DateTimeOriginal, after some other bytes. */
function exif(date: string, little: boolean): ArrayBuffer {
  const offset = 20
  const buffer = new ArrayBuffer(offset + 6 + 64)
  new Uint8Array(buffer).set([0x45, 0x78, 0x69, 0x66, 0, 0], offset)
  const v = new DataView(buffer, offset + 6)
  v.setUint16(0, little ? 0x4949 : 0x4d4d)
  v.setUint16(2, 42, little)
  v.setUint32(4, 8, little)
  // IFD0: one entry pointing to the Exif IFD at 26
  v.setUint16(8, 1, little)
  v.setUint16(10, 0x8769, little)
  v.setUint32(18, 26, little)
  // Exif IFD: DateTimeOriginal, text at 44
  v.setUint16(26, 1, little)
  v.setUint16(28, 0x9003, little)
  v.setUint32(36, 44, little)
  const text = `${date} 23:59:01`
  for (let i = 0; i < text.length; i++) v.setUint8(44 + i, text.charCodeAt(i))
  return buffer
}

describe('readCaptureDay', () => {
  it('reads the capture date in both byte orders', () => {
    expect(readCaptureDay(exif('2026:12:31', true))).toBe('2026-12-31')
    expect(readCaptureDay(exif('2026:12:31', false))).toBe('2026-12-31')
  })
  it('returns null without a usable date', () => {
    expect(readCaptureDay(new ArrayBuffer(50))).toBeNull()
    expect(readCaptureDay(exif('0000:00:00', true))).toBeNull()
    expect(readCaptureDay(exif('2026:02:31', true))).toBeNull()
    expect(readCaptureDay(exif('2026:12:31', true).slice(0, 60))).toBeNull()
  })
})

describe('parseDraft', () => {
  const draft = { ...emptyDraft(TODAY, 'run'), km: '5,25', minutes: '75' }

  it('turns text into values, with minutes over an hour', () => {
    expect(parseDraft({ ...draft, seconds: '5' }, TODAY)).toEqual({
      value: { day: TODAY, kind: 'run', km: 5.25, seconds: 4505 },
    })
  })
  it.each([
    { day: '' },
    { day: '2027-01-03' },
    { km: '' },
    { km: '0.001' },
    { km: 'abc' },
    { minutes: '' },
    { minutes: '4.5' },
    { seconds: '60' },
  ])('rejects %o', (change) => {
    expect(parseDraft({ ...draft, ...change }, TODAY)).toHaveProperty('error')
  })
})

describe('totals and weeks', () => {
  const s = (km: number, seconds: number): ExerciseSession => ({
    id: String(km),
    day: TODAY,
    kind: 'walk',
    km,
    seconds,
    photoPath: null,
    createdAt: '2027-01-02T03:00:00+00:00',
  })

  it('sums without floating point dust', () => {
    expect(sumSessions([s(0.1, 60), s(0.2, 30)])).toEqual({
      km: 0.3,
      seconds: 90,
      count: 2,
    })
  })
  it('starts the week on Monday, across a year change', () => {
    const week = weekKeys(TODAY)
    expect(week[0]).toBe('2026-12-28')
    expect(week[6]).toBe('2027-01-03')
    expect(weekKeys('2027-01-03')).toEqual(week)
  })
  it('formats durations', () => {
    expect(formatDuration(3900)).toBe('1 ชม. 5 นาที')
    expect(formatDuration(1935)).toBe('32 นาที 15 วิ')
    expect(formatHm(3599)).toBe('1:00')
  })
})

describe('calories', () => {
  const walk = { kind: 'walk', km: 4.8, seconds: 3600 } as const
  const run = { kind: 'run', km: 9, seconds: 3600 } as const
  const typo = { kind: 'walk', km: 83, seconds: 331 } as const

  it('follows the ACSM walking and running equations', () => {
    // 80 m/min: 11.5 ml/kg/min; 150 m/min: 33.5 ml/kg/min
    expect(sessionKcal(walk, 70)).toBeCloseTo(241.5)
    expect(sessionKcal(run, 70)).toBeCloseTo(703.5)
  })
  it('leaves out rounds with an impossible speed', () => {
    expect(sessionKcal(typo, 70)).toBeNull()
    expect(sumKcal([walk, typo, run], 70)).toBeCloseTo(945)
  })
  it('only says 100% once the goal is reached, and goes past it', () => {
    expect(goalProgress(999.4, 1000)).toEqual({ percent: 99, left: 1 })
    expect(goalProgress(1000, 1000)).toEqual({ percent: 100, left: 0 })
    expect(goalProgress(1500, 1000)).toEqual({ percent: 150, left: 0 })
  })
  it('counts only rounds recorded since the goal started', () => {
    const at = (id: string, day: string, createdAt: string) => ({
      ...walk,
      id,
      day,
      createdAt,
      photoPath: null,
    })
    const list = [
      at('a', '2027-01-01', '2027-01-02T03:00:00+00:00'),
      at('b', '2027-01-02', '2027-01-02T03:00:00.123456+00:00'),
      at('c', '2027-01-03', '2027-01-03T03:00:00+00:00'),
    ]
    const goal = (startedAt: string): Goal => ({
      id: 'g',
      goalKcal: 400,
      startedAt,
      finalKcal: null,
      reachedDay: null,
    })
    expect(sessionsOfGoal(list, goal('-infinity'))).toHaveLength(3)
    expect(
      sessionsOfGoal(list, goal('2027-01-02T12:00:00+00:00')).map((s) => s.id)
    ).toEqual(['c'])
    expect(reachedDay(list, 70, 400)).toBe('2027-01-02')
    expect(reachedDay(list, 70, 4000)).toBeNull()
  })
})
