import { describe, expect, it } from 'vitest'
import {
  type EconomicEvent,
  formatCountdown,
  formatValue,
  groupByThaiDay,
  isAwaitingResult,
  matchesFilters,
  shiftWeek,
  weekRange,
  weekStartKey,
} from './events'
import { explainEvent } from './explanations'

const ev = (over: Partial<EconomicEvent>): EconomicEvent => ({
  value_id: 1,
  event_id: 1,
  event_code: null,
  event_name: 'Nonfarm Payrolls',
  country_code: 'US',
  currency: 'USD',
  time_utc: '2026-12-04T13:30:00Z',
  importance: 3,
  event_type: 1,
  unit: 'job',
  multiplier: 1,
  digits: 0,
  actual: null,
  forecast: 200,
  previous: 150,
  revised_previous: null,
  impact: 0,
  ...over,
})

describe('economic calendar weeks (Thai time)', () => {
  it('starts the week on Monday 00:00 Bangkok', () => {
    // Sunday 2026-12-06 20:00 UTC = Monday 03:00 in Bangkok
    expect(weekStartKey(new Date('2026-12-06T20:00:00Z'))).toBe('2026-12-07')
    // Sunday 2026-12-06 16:00 UTC = Sunday 23:00 in Bangkok
    expect(weekStartKey(new Date('2026-12-06T16:00:00Z'))).toBe('2026-11-30')
    const { from, to } = weekRange('2026-12-07')
    expect(from.toISOString()).toBe('2026-12-06T17:00:00.000Z')
    expect(to.toISOString()).toBe('2026-12-13T17:00:00.000Z')
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04')
  })

  it('groups late US releases on the next Thai day', () => {
    const groups = groupByThaiDay([
      ev({ value_id: 2, time_utc: '2026-12-09T19:00:00Z' }), // Thu 02:00
      ev({ value_id: 1, time_utc: '2026-12-09T13:30:00Z' }), // Wed 20:30
    ])
    expect(groups.map((g) => g.key)).toEqual(['2026-12-09', '2026-12-10'])
  })
})

describe('economic calendar values', () => {
  it('formats like MT5', () => {
    expect(formatValue(227, ev({}))).toBe('227K')
    expect(
      formatValue(0.3, ev({ unit: 'percent', multiplier: 0, digits: 1 }))
    ).toBe('0.3%')
    expect(
      formatValue(1234.5, ev({ multiplier: 2, digits: 1, unit: 'currency' }))
    ).toBe('1,234.5M')
    expect(formatValue(null, ev({}))).toBe('')
  })

  it('marks released indicators without an actual as awaiting', () => {
    const now = new Date('2026-12-04T13:35:00Z')
    expect(isAwaitingResult(ev({}), now)).toBe(true)
    expect(isAwaitingResult(ev({ actual: 250 }), now)).toBe(false)
    expect(isAwaitingResult(ev({ event_type: 0 }), now)).toBe(false) // speech
    expect(isAwaitingResult(ev({}), new Date('2026-12-04T13:00:00Z'))).toBe(
      false
    )
  })

  it('filters by importance and currency, holidays by currency only', () => {
    expect(matchesFilters(ev({}), [2, 3], ['USD'])).toBe(true)
    expect(matchesFilters(ev({ importance: 1 }), [2, 3], ['USD'])).toBe(false)
    expect(matchesFilters(ev({ currency: 'CAD' }), [2, 3], ['USD'])).toBe(false)
    expect(
      matchesFilters(ev({ importance: 0, event_type: 2 }), [3], ['USD'])
    ).toBe(true)
  })

  it('counts down in Thai', () => {
    expect(formatCountdown((2 * 60 + 15) * 60_000)).toBe('2 ชม. 15 นาที')
    expect(formatCountdown(45 * 60_000)).toBe('45 นาที')
    expect(formatCountdown((3 * 24 + 4) * 3_600_000)).toBe('3 วัน 4 ชม.')
  })

  it('explains common high-impact releases', () => {
    expect(explainEvent('Nonfarm Payrolls', 'USD')).toContain('NFP')
    expect(explainEvent('Core CPI m/m', 'USD')).toContain('Core CPI')
    expect(explainEvent('CPI y/y', 'EUR')).toContain('ค่าเงินประเทศนั้น')
    expect(explainEvent('Building Permits', 'USD')).toBeNull()
  })
})
