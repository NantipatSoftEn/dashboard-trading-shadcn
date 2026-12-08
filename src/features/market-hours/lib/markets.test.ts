import { describe, expect, it } from 'vitest'
import {
  formatCountdown,
  formatThaiWindow,
  isMarketOpen,
  lastThaiHour,
  MARKETS,
  marketStatus,
  marketWindows,
} from './markets'

const m = (id: string) => MARKETS.find((x) => x.id === id)!

describe('market hours', () => {
  it('gives the agreed Thai hours in December (no DST in Europe/US)', () => {
    // Tuesday 2026-12-08
    const day = new Date('2026-12-08T05:00:00Z')
    const expected: Record<string, string> = {
      australia: '05:00–14:00',
      japan: '07:00–16:00',
      china: '08:00–17:00',
      european: '14:00–23:00',
      london: '15:00–24:00',
      comex: '20:00–04:00',
      usa: '21:00–04:00',
    }
    for (const [id, hours] of Object.entries(expected)) {
      expect(formatThaiWindow(marketStatus(m(id), day).window)).toBe(hours)
    }
  })

  it('follows daylight saving in July', () => {
    const day = new Date('2026-07-07T05:00:00Z') // Tuesday noon in Thailand
    const hours = (id: string) =>
      formatThaiWindow(marketStatus(m(id), day).window)
    expect(hours('australia')).toBe('06:00–15:00')
    expect(hours('london')).toBe('14:00–23:00')
    expect(hours('comex')).toBe('19:00–03:00')
    expect(hours('usa')).toBe('20:00–03:00')
  })

  it('is closed at the weekend and counts down to Monday', () => {
    // Saturday 2026-12-12 12:00 Thai time
    const sat = new Date('2026-12-12T05:00:00Z')
    for (const market of MARKETS) expect(isMarketOpen(market, sat)).toBe(false)
    const s = marketStatus(m('australia'), sat)
    expect(s.open).toBe(false)
    // Monday 09:00 Sydney (AEDT) = Sunday 22:00 UTC
    expect(s.nextChange.toISOString()).toBe('2026-12-13T22:00:00.000Z')
  })

  it('reports an open market with its closing time', () => {
    const now = new Date('2026-12-08T09:00:00Z') // 16:00 Thai
    const s = marketStatus(m('london'), now)
    expect(s.open).toBe(true)
    expect(s.nextChange.toISOString()).toBe('2026-12-08T17:00:00.000Z')
    expect(isMarketOpen(m('japan'), now)).toBe(false) // 18:00 Tokyo
  })

  it('lists windows inside a range', () => {
    const from = new Date('2026-12-07T22:00:00Z') // Tue 05:00 Thai
    const to = new Date('2026-12-08T22:00:00Z')
    expect(marketWindows(m('comex'), from, to)).toHaveLength(1) // Tue 20:00 – Wed 04:00 Thai
  })

  it('finds the last 05:00 Thai time', () => {
    expect(
      lastThaiHour(new Date('2026-12-08T21:30:00Z'), 5).toISOString()
    ).toBe('2026-12-07T22:00:00.000Z')
  })

  it('formats countdowns', () => {
    expect(formatCountdown(135 * 60_000)).toBe('2 ชม. 15 นาที')
    expect(formatCountdown(45 * 60_000)).toBe('45 นาที')
  })
})
