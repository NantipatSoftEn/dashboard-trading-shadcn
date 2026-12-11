import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import { pct, toDays, toWeeks, weekdayStats, weekHistory } from './weekdays'

const DAY = 86400
// Monday 2026-01-05 00:00 broker time
const MON = Date.UTC(2026, 0, 5) / 1000

function bar(t: number, o: number, h: number, l: number, c: number): Candle {
  return {
    utc: t,
    server: t,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: 0,
    spread: 0,
  }
}

/** One Monday–Friday week from [open, high, low, close] per day */
function week(start: number, days: [number, number, number, number][]) {
  return days.map(([o, h, l, c], i) => bar(start + i * DAY, o, h, l, c))
}

describe('toDays', () => {
  it('folds a Sunday bar into the Monday after it and drops Saturday', () => {
    const days = toDays([
      bar(MON - DAY, 100, 104, 99, 103), // Sunday
      bar(MON, 103, 106, 101, 105),
      bar(MON + 5 * DAY, 1, 1, 1, 1), // Saturday
    ])
    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({
      weekday: 1,
      open: 100,
      high: 106,
      low: 99,
      close: 105,
    })
  })

  it('groups days into Monday-based weeks', () => {
    const w = toWeeks(
      toDays([bar(MON + DAY, 1, 1, 1, 1), bar(MON + 7 * DAY, 1, 1, 1, 1)])
    )
    expect(w.map((x) => x.start)).toEqual([MON, MON + 7 * DAY])
  })
})

describe('weekdayStats', () => {
  // Week 1: Monday up, High broken Wednesday, Friday falls against Mon–Thu, closes low
  const w1 = week(MON, [
    [100, 105, 99, 104],
    [104, 105, 103, 104.5],
    [104.5, 110, 104, 109],
    [109, 111, 108, 110],
    [110, 110, 100, 101],
  ])
  // Week 2: gap up from 101 to 103, Monday trades back to 101 (filled), Monday down
  const w2 = week(MON + 7 * DAY, [
    [103, 103.5, 100.5, 101.5],
    [101.5, 102, 98, 99],
  ])
  const s = weekdayStats([...w1, ...w2], 0.01)

  it('counts weeks and per-day direction', () => {
    expect(s.weeks).toBe(2)
    expect(s.rows[0].count).toBe(2)
    expect(s.rows[0].green).toEqual({ hit: 1, of: 2 })
    expect(s.rows[0].red).toEqual({ hit: 1, of: 2 })
    expect(s.rows[0].avgRange).toBeCloseTo((600 + 300) / 2)
  })

  it('finds the day holding the week High/Low on complete weeks', () => {
    expect(s.rows[3].weekHigh).toEqual({ hit: 1, of: 1 }) // Thursday 111
    expect(s.rows[0].weekLow).toEqual({ hit: 1, of: 1 }) // Monday 99
  })

  it('checks Monday breaks and direction against the week', () => {
    expect(s.monday.highBroken).toEqual({ hit: 1, of: 2 })
    expect(s.monday.lowBroken).toEqual({ hit: 1, of: 2 })
    expect(s.monday.bothBroken).toEqual({ hit: 0, of: 2 })
    // Week 1: Monday up, week 100 -> 101 up; week 2: Monday down, week down
    expect(s.monday.sameAsWeek).toEqual({ hit: 2, of: 2 })
  })

  it('checks Friday against Monday–Thursday and its close in the week range', () => {
    expect(s.friday.againstMonThu).toEqual({ hit: 1, of: 1 })
    // Range 99..111, close 101 is in the bottom 20%
    expect(s.friday.closeNearLow).toEqual({ hit: 1, of: 1 })
    expect(s.friday.closeNearHigh).toEqual({ hit: 0, of: 1 })
  })

  it('measures the Monday gap and whether it filled', () => {
    expect(s.gap.count).toBe(1)
    expect(s.gap.up).toBe(1)
    expect(s.gap.avgAbs).toBeCloseTo(200)
    expect(s.gap.filled).toEqual({ hit: 1, of: 1 })
    expect(s.gap.bigFilled).toEqual({ hit: 0, of: 0 })
    expect(pct(s.gap.filled)).toBe(100)
  })

  it('limits weeks by start time', () => {
    const later = weekdayStats([...w1, ...w2], 0.01, { from: MON + DAY })
    expect(later.weeks).toBe(1)
    // The gap still compares with the week before the range
    expect(later.gap.count).toBe(1)
    expect(weekdayStats([...w1, ...w2], 0.01, { to: MON }).weeks).toBe(1)
  })

  it('counts only kept bars per day and keeps weeks by their first bar', () => {
    const all = [...w1, ...w2]
    // Keep week 1's Thursday and week 2's Monday
    const kept = new Set([3, 5])
    const k = weekdayStats(all, 0.01, { keep: (i) => kept.has(i) })
    expect(k.rows[0].count).toBe(1)
    expect(k.rows[1].count).toBe(0)
    expect(k.rows[3].weekHigh).toEqual({ hit: 1, of: 1 })
    expect(k.weeks).toBe(1)
    expect(k.monday.highBroken.of).toBe(1)
    expect(weekHistory(all, 0.01, { keep: (i) => kept.has(i) })).toHaveLength(1)
  })
})

describe('weekHistory', () => {
  it('builds the W1 bar from the days and finds the High/Low days', () => {
    const candles = [
      bar(MON - DAY, 100, 101, 98, 100), // Sunday stub, folded into Monday
      ...week(MON, [
        [100, 103, 99, 102],
        [102, 105, 101, 104],
        [104, 104, 97, 98],
        [98, 105, 97, 104],
        [104, 106, 103, 105],
      ]),
      ...week(MON + 7 * DAY, [
        [105, 107, 104, 106],
        [106, 106, 100, 101],
      ]),
    ]
    const [a, b] = weekHistory(candles, 0.01)
    expect(a).toMatchObject({
      open: 100,
      high: 106,
      low: 97,
      close: 105,
      highSlot: 4,
      lowSlot: 2, // Wednesday and Thursday tie at 97: earlier day wins
      firstHigh: 103,
      firstLow: 98,
      dir: 1,
      complete: true,
    })
    expect(a.range).toBeCloseTo(900)
    expect(a.changePct).toBeCloseTo(5)
    expect(a.bars[0].index).toBe(1) // Monday's own bar, after the Sunday stub
    expect(b).toMatchObject({ dir: -1, complete: false, highSlot: 0 })
    expect(weekHistory(candles, 0.01, { from: MON + 7 * DAY })).toHaveLength(1)
  })
})
