import { describe, expect, it } from 'vitest'
import {
  backtest,
  buildSeries,
  type ForecastBar,
  forecastAt,
  higherTrend,
  trendDir,
} from './phase-forecast'
import { type PhaseBar } from './phases'

const H = 3600
const P: Record<string, PhaseBar> = {
  c: { phase: 'consolidation', dir: 0 },
  E: { phase: 'expansion', dir: 1 },
  e: { phase: 'expansion', dir: -1 },
  R: { phase: 'retracement', dir: 1 },
  V: { phase: 'reversal', dir: 1 },
}

/** Bars rising 1 per bar (high +0.5, low −0.5) and labels from a string like "ccEER". */
function make(pattern: string, closes?: number[]) {
  const bars: ForecastBar[] = pattern.split('').map((_, i) => {
    const c = closes?.[i] ?? 100 + i
    return { server: i * H, open: c - 0.5, close: c, high: c + 0.5, low: c - 1 }
  })
  const labels = pattern.split('').map((ch) => P[ch])
  return { bars, labels }
}

describe('trendDir', () => {
  it('turns on a reversal', () => {
    expect(trendDir('expansion-up')).toBe(1)
    expect(trendDir('retracement-down')).toBe(-1)
    expect(trendDir('reversal-up')).toBe(-1)
    expect(trendDir('consolidation')).toBe(0)
  })
})

describe('forecastAt', () => {
  // c→E three times: twice E→R, once E→c
  const { bars, labels } = make('ccEERccEEcccEERcEE')
  const s = buildSeries(bars, labels, 0.01, 'H1')

  it('cuts segments', () => {
    expect(s.segs.map((g) => g.key[0] + (g.to - g.from + 1))).toEqual([
      'c2',
      'e2',
      'r1',
      'c2',
      'e2',
      'c3',
      'e2',
      'r1',
      'c1',
      'e2',
    ])
    expect(s.segs[1].move).toBeCloseTo(200)
  })

  it('counts only segments that ended before the bar', () => {
    const f = forecastAt(s, bars.length - 1)!
    expect(f.key).toBe('expansion-up')
    expect(f.barsSoFar).toBe(2)
    expect(f.base.n).toBe(3)
    expect(f.base.outcomes[0]).toMatchObject({ key: 'retracement-up', n: 2 })
    expect(f.base.outcomes[0].pct).toBeCloseTo(66.67, 1)
    expect(f.actual).toBeNull()
    // As of the first E only the start is known: no past expansions
    const early = forecastAt(s, 2)!
    expect(early.base.n).toBe(0)
    expect(early.actual).toBe('retracement-up')
  })

  it('splits by length so far', () => {
    // At bar 12 (first bar of the 3rd E) all past E segments lasted >= 1 bar
    const f = forecastAt(s, 12)!
    const len = f.reasons.find((r) => r.kind === 'length')!
    expect(len.odds.n).toBe(2)
    expect(f.usualBars).toBe(2)
  })
})

describe('higher TF reason', () => {
  it('reads the last closed higher bar in known mode', () => {
    const hb: ForecastBar[] = [0, 1, 2].map((i) => ({
      server: i * 4 * H,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
    }))
    const hl = [P.E, P.e, P.c]
    const known = higherTrend(hb, hl, 'H4', 'known')
    const hind = higherTrend(hb, hl, 'H4', 'hindsight')
    expect(known(3 * H)).toBeNull()
    expect(known(4 * H)).toBe(1)
    expect(hind(4 * H)).toBe(-1)
    const { bars, labels } = make('ccEE')
    const s = buildSeries(bars, labels, 0.01, 'H1', known)
    // E starts at bar 2 and is known at 3h: no higher bar closed yet
    expect(s.segs[1].align).toBeNull()
    const s2 = buildSeries(bars, labels, 0.01, 'H1', hind)
    expect(s2.segs[1].align).toBe('with')
  })
})

describe('retracement depth', () => {
  it('measures the pullback against the leg', () => {
    // Leg from 99 (low) to 104.5 (high), pulls back to low 101
    const closes = [100, 100, 102, 104, 102.5, 102]
    const { bars, labels } = make('ccEERR', closes)
    const s = buildSeries(bars, labels, 0.01, 'H1')
    // leg: bars 2-3, high 104.5, low 101 → size 3.5; pullback low 101 → depth 1
    expect(s.segs[2].depth).toBeCloseTo(1, 5)
    const f = forecastAt(s, 4)!
    expect(f.reasons.some((r) => r.kind === 'depth')).toBe(true)
  })
})

describe('backtest', () => {
  it('scores the most likely next phase on the later segments', () => {
    const { bars, labels } = make('cEcEcEcEcEcEcEcEcEcE')
    const b = backtest(buildSeries(bars, labels, 0.01, 'H1'))!
    expect(b.accuracy).toBe(100)
    expect(b.random).toBe(100)
    expect(b.total).toBeGreaterThan(0)
  })
})
