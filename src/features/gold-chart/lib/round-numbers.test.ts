import { describe, expect, it } from 'vitest'
import { roundLevels, roundTier } from './round-numbers'

describe('roundTier', () => {
  it('ranks x00 over x50 over x25', () => {
    expect(roundTier(4100)).toBe(0)
    expect(roundTier(4050)).toBe(1)
    expect(roundTier(4025)).toBe(2)
    expect(roundTier(4075)).toBe(2)
  })
})

describe('roundLevels', () => {
  it('lists every step inside the range', () => {
    const { step, levels } = roundLevels(4010, 4110, 25)
    expect(step).toBe(25)
    expect(levels.map((l) => l.price)).toEqual([4025, 4050, 4075, 4100])
    expect(levels.map((l) => l.tier)).toEqual([2, 1, 2, 0])
  })
  it('widens the step when zoomed far out', () => {
    const { step, levels } = roundLevels(1000, 4500, 25, 40)
    expect(step).toBe(100)
    expect(levels.length).toBeLessThanOrEqual(40)
  })
  it('handles an empty range', () => {
    expect(roundLevels(NaN, 1, 25).levels).toEqual([])
  })
})
