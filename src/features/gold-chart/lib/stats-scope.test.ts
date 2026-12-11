import { describe, expect, it } from 'vitest'
import {
  parseStatsRange,
  phaseForBars,
  phaseKeep,
  statsBounds,
} from './stats-scope'

const T = Date.UTC(2026, 2, 31, 16) / 1000 // 31 Mar 2026 16:00

describe('statsBounds', () => {
  it('is open for all', () => {
    expect(statsBounds({ kind: 'preset', preset: 'all' }, T)).toEqual([
      undefined,
      undefined,
    ])
  })
  it('counts back years and months from the newest bar', () => {
    expect(statsBounds({ kind: 'preset', preset: '1y' }, T)[0]).toBe(
      Date.UTC(2025, 2, 31) / 1000
    )
    // 1 month before 31 Mar is the last day of February
    expect(statsBounds({ kind: 'last', n: 1, unit: 'month' }, T)[0]).toBe(
      Date.UTC(2026, 1, 28) / 1000
    )
    expect(statsBounds({ kind: 'last', n: 2, unit: 'year' }, T)[0]).toBe(
      Date.UTC(2024, 2, 31) / 1000
    )
  })
  it('includes both picked days', () => {
    expect(
      statsBounds({ kind: 'dates', from: '2020-01-01', to: '2020-12-31' }, T)
    ).toEqual([Date.UTC(2020, 0, 1) / 1000, Date.UTC(2021, 0, 1) / 1000 - 1])
  })
})

describe('parseStatsRange', () => {
  it('falls back to all on bad input', () => {
    expect(parseStatsRange({ kind: 'last', n: -1, unit: 'year' })).toEqual({
      kind: 'preset',
      preset: 'all',
    })
    expect(parseStatsRange(null).kind).toBe('preset')
    expect(parseStatsRange({ kind: 'dates', from: '2020-01-01' })).toEqual({
      kind: 'dates',
      from: '2020-01-01',
      to: undefined,
    })
  })
})

describe('phase filter', () => {
  const known = [
    { phase: 'consolidation', dir: 0 },
    { phase: 'expansion', dir: 1 },
    { phase: 'retracement', dir: 1 },
  ] as const
  const hindsight = [
    { phase: 'expansion', dir: 1 },
    { phase: 'expansion', dir: 1 },
    { phase: 'retracement', dir: 1 },
  ] as const

  it('uses the previous bar in known mode', () => {
    const p = phaseForBars('known', [...known], [...hindsight])
    expect(p[0]).toBeNull()
    expect(p[2]).toEqual(known[1])
    const keep = phaseKeep('expansion-up', p)!
    expect([0, 1, 2].filter(keep)).toEqual([2])
  })

  it('uses the bar itself in hindsight mode', () => {
    const p = phaseForBars('hindsight', [...known], [...hindsight])
    expect([0, 1, 2].filter(phaseKeep('expansion-up', p)!)).toEqual([0, 1])
    expect(phaseKeep('all', p)).toBeUndefined()
  })
})
