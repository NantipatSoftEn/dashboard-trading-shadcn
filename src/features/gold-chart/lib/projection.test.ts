import { describe, expect, it } from 'vitest'
import { type Candle } from './candles'
import {
  biasOf,
  branchPath,
  buildPeriods,
  computeProjection,
  measureOdds,
} from './projection'

const DAY = 86400
// Monday 2026-12-07 00:00 broker time, read as UTC
const MON = Date.UTC(2026, 11, 7) / 1000

function bar(
  server: number,
  o: number,
  h: number,
  l: number,
  c: number
): Candle {
  return {
    utc: server,
    server,
    open: o,
    high: h,
    low: l,
    close: c,
    volume: 1,
    spread: 0,
  }
}

describe('projection', () => {
  it('groups H1 bars into broker days and drops weekend stubs', () => {
    const p = buildPeriods(
      [
        bar(MON - DAY, 1, 1, 1, 1), // Sunday stub
        bar(MON, 10, 12, 9, 11),
        bar(MON + 3600, 11, 15, 10, 14),
        bar(MON + DAY, 14, 16, 13, 15),
      ],
      'H1'
    )
    expect(p).toHaveLength(2)
    expect(p[0]).toMatchObject({ open: 10, high: 15, low: 9, close: 14 })
  })

  it('reads the bias from the close against the previous high / low', () => {
    const prev = {
      key: 0,
      start: 0,
      end: 1,
      open: 10,
      high: 20,
      low: 10,
      close: 15,
    }
    expect(biasOf({ ...prev, close: 21 }, prev)).toBe('up')
    expect(biasOf({ ...prev, close: 9 }, prev)).toBe('down')
    expect(biasOf({ ...prev, close: 19 }, prev)).toBe('none')
  })

  it('measures how often the next period breaks the reference high', () => {
    // day0 range 10-20, day1 closes 22 (> 20: up), day2 breaks 25 (high of day1), day3 last
    const days = [
      bar(MON, 15, 20, 10, 15),
      bar(MON + DAY, 15, 25, 14, 22),
      bar(MON + 2 * DAY, 22, 27, 21, 26),
      bar(MON + 3 * DAY, 26, 27, 25, 26),
    ]
    const odds = measureOdds(buildPeriods(days, 'D1'))
    expect(odds.up.n).toBe(1)
    expect(odds.up.breakHigh).toBe(1)
    expect(odds.up.breakLow).toBe(0)
    expect(odds.up.extHigh).toBeCloseTo(2 / 11)
  })

  it('projects the next weekday when the last day is over', () => {
    const days = [
      bar(MON, 15, 20, 10, 15),
      bar(MON + DAY, 15, 25, 14, 22),
      bar(MON + 2 * DAY, 22, 27, 21, 26),
      bar(MON + 3 * DAY, 26, 27, 25, 26),
      bar(MON + 4 * DAY, 26, 30, 24, 29), // Friday closes above Thursday high
    ]
    const p = computeProjection(days, 'D1', MON + 5 * DAY + 3600)!
    expect(p.bias).toBe('up')
    expect(p.current.start).toBe(MON + 7 * DAY) // Monday, weekend skipped
    expect(p.up.level).toBe(30)
    expect(p.current.high).toBeNull()
  })

  it('projects the running day with its high so far', () => {
    const days = [
      bar(MON, 15, 20, 10, 15),
      bar(MON + DAY, 15, 25, 14, 22),
      bar(MON + 2 * DAY, 22, 27, 21, 26),
      bar(MON + 3 * DAY, 26, 28, 25, 26),
    ]
    const p = computeProjection(days, 'D1', MON + 3 * DAY + 3600)!
    expect(p.ref.high).toBe(27)
    expect(p.up.hit).toBe(true)
  })

  it('draws a path that reaches the level halfway and the target at the end', () => {
    const pts = branchPath(0, 100, 0, 6 * 3600, 'H1', 110, 120, false)
    expect(pts).toHaveLength(7)
    expect(pts[3].value).toBe(110)
    expect(pts[6].value).toBe(120)
  })

  it('skips the weekend gap: only the bars of the projected day are drawn', () => {
    const fri = MON + 4 * DAY + 22 * 3600
    const pts = branchPath(
      fri,
      100,
      MON + 7 * DAY,
      MON + 8 * DAY,
      'H1',
      110,
      120,
      false
    )
    expect(pts).toHaveLength(26)
    expect(pts[1].time).toBe(MON + 7 * DAY)
  })
})
