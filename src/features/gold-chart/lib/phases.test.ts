import { describe, expect, it } from 'vitest'
import {
  atr,
  detectPhases,
  knownPhases,
  type OhlcBar,
  phaseSegments,
} from './phases'

/** Bar with 0.3 wicks on both sides */
const bar = (open: number, close: number): OhlcBar => ({
  open,
  close,
  high: Math.max(open, close) + 0.3,
  low: Math.min(open, close) - 0.3,
})

/** 10 bars swinging between 100.5 and 101.5 */
const range = Array.from({ length: 10 }, (_, i) =>
  i % 2 ? bar(101.5, 100.5) : bar(100.5, 101.5)
)

const label = (bars: OhlcBar[]) =>
  detectPhases(bars).bars.map((p) =>
    p.dir === 0
      ? p.phase.slice(0, 3)
      : `${p.phase.slice(0, 3)}${p.dir > 0 ? '+' : '-'}`
  )

describe('atr', () => {
  it('averages the true range', () => {
    expect(atr(range)[9]).toBeCloseTo(1.6, 5)
    expect(atr([])).toEqual([])
  })
})

describe('detectPhases', () => {
  it('returns nothing for no bars', () => {
    expect(detectPhases([])).toEqual({ bars: [], boxes: [] })
  })

  it('walks consolidation → expansion → retracement → expansion → reversal → expansion', () => {
    const bars = [
      ...range,
      bar(101.5, 105), // 10 breakout with displacement
      bar(105, 108), // 11
      bar(108, 111), // 12 leg high
      bar(111, 107), // 13 closes under bar 12's low: pullback
      bar(107, 106), // 14 pullback low 105.7, above the origin 101.8
      bar(106, 113), // 15 closes over the old high: new leg up
      bar(113, 108), // 16
      bar(108, 103), // 17 closes under the leg origin 105.7: reversal
      bar(103, 99), // 18 leg down
    ]
    expect(label(bars)).toEqual([
      ...Array(10).fill('con'),
      'exp+',
      'exp+',
      'exp+',
      'ret+',
      'ret+',
      'rev+', // reversal starts at the leg's extreme (bar 15)
      'rev+',
      'rev+',
      'exp-',
    ])

    const res = detectPhases(bars)
    expect(res.bars[13].phase).toBe('retracement')
    expect(res.bars[15].phase).toBe('reversal')
    expect(res.boxes).toHaveLength(1)
    expect(res.boxes[0]).toMatchObject({
      from: 0,
      to: 9,
      high: 101.8,
      low: 100.2,
    })
    expect(res.boxes[0].eq).toBeCloseTo(101, 5)
  })

  it('goes back to expansion when a retracement closes past the leg high', () => {
    const bars = [
      ...range,
      bar(101.5, 105),
      bar(105, 108), // 11 high 108.3, low 104.7
      bar(108, 104), // 12 pullback
      bar(104, 110), // 13 closes over 108.3
    ]
    const p = detectPhases(bars).bars
    expect(p[12]).toEqual({ phase: 'retracement', dir: 1 })
    expect(p[13]).toEqual({ phase: 'expansion', dir: 1 })
  })

  it('treats a close outside the range without displacement as a fake breakout', () => {
    const bars = [
      ...range,
      bar(101.5, 101.9), // closes over 101.8 but tiny body
      bar(101.9, 101.6),
      bar(101.6, 101.7),
    ]
    const res = detectPhases(bars)
    expect(res.bars.every((p) => p.phase === 'consolidation')).toBe(true)
    expect(res.boxes[0].to).toBe(12)
    expect(res.boxes[0].high).toBeCloseTo(102.2, 5)
  })

  it('starts a new consolidation after a leg stalls', () => {
    const stall = Array.from({ length: 6 }, (_, i) =>
      i % 2 ? bar(108.5, 108) : bar(108, 108.5)
    )
    const bars = [...range, bar(101.5, 105), bar(105, 108.8), ...stall]
    const res = detectPhases(bars)
    expect(res.boxes).toHaveLength(2)
    expect(res.bars[res.bars.length - 1].phase).toBe('consolidation')
    expect(res.bars[11]).toEqual({ phase: 'expansion', dir: 1 })
  })

  it('handles a reversal on the last bar', () => {
    const bars = [...range, bar(101.5, 105), bar(105, 108), bar(108, 99)]
    const p = detectPhases(bars).bars
    expect(p[p.length - 1]).toEqual({ phase: 'reversal', dir: 1 })
  })
})

describe('phaseSegments', () => {
  it('merges runs of the same phase and direction', () => {
    const segs = phaseSegments([
      { phase: 'consolidation', dir: 0 },
      { phase: 'consolidation', dir: 0 },
      { phase: 'expansion', dir: 1 },
      { phase: 'expansion', dir: -1 },
    ])
    expect(segs.map((s) => [s.from, s.to])).toEqual([
      [0, 1],
      [2, 2],
      [3, 3],
    ])
  })
})

describe('knownPhases', () => {
  const bars = [
    ...range,
    bar(101.5, 102.2), // 10 closes above the range, no displacement yet
    bar(102.2, 105), // 11 displacement
    bar(105, 108), // 12
    bar(108, 107), // 13
    bar(107, 106.5), // 14
  ]

  it('equals detectPhases on every prefix', () => {
    const known = knownPhases(bars)
    for (let i = 0; i < bars.length; i++) {
      expect(known[i]).toEqual(detectPhases(bars.slice(0, i + 1)).bars[i])
    }
  })

  it('does not use later bars', () => {
    const hindsight = detectPhases(bars).bars
    const known = knownPhases(bars)
    // Hindsight: bar 10 is the breakout of an expansion confirmed by bar 11
    expect(hindsight[10].phase).toBe('expansion')
    // At bar 10's close the displacement had not happened yet
    expect(known[10].phase).toBe('consolidation')
    expect(known[bars.length - 1]).toEqual(hindsight[bars.length - 1])
  })

  it('returns nothing for no bars', () => {
    expect(knownPhases([])).toEqual([])
  })
})
