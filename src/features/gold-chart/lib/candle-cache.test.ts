import { describe, expect, it } from 'vitest'
import {
  cachePlan,
  mergeSeries,
  readSeries,
  REFETCH_BARS,
  writeSeries,
} from './candle-cache'
import { type CandleTuple } from './candles'

const bar = (server: number, close = 1): CandleTuple => [
  server - 7200,
  server,
  1,
  2,
  0,
  close,
  10,
  20,
]
const series = (n: number) => Array.from({ length: n }, (_, i) => bar(i * 3600))

describe('candle cache', () => {
  const v = { syncedAt: 's1', resetAt: 'r1' }

  it('downloads everything with no cache or after a full re-pull', () => {
    expect(cachePlan(null, v)).toEqual({ kind: 'full' })
    expect(
      cachePlan({ syncedAt: 's1', resetAt: 'r0', candles: series(10) }, v)
    ).toEqual({ kind: 'full' })
  })

  it('reuses the cache until the next sync', () => {
    expect(cachePlan({ ...v, candles: series(10) }, v)).toEqual({ kind: 'hit' })
  })

  it('after a sync fetches from a few bars before the last cached one', () => {
    const plan = cachePlan(
      { syncedAt: 's0', resetAt: 'r1', candles: series(10) },
      v
    )
    expect(plan).toEqual({ kind: 'since', from: (10 - REFETCH_BARS) * 3600 })
  })

  it('replaces overlapping bars and appends new ones', () => {
    const fresh = [bar(8 * 3600, 9), bar(9 * 3600, 9), bar(10 * 3600, 9)]
    const merged = mergeSeries(series(10), fresh)
    expect(merged).toHaveLength(11)
    expect(merged.slice(8).map((c) => c[5])).toEqual([9, 9, 9])
    expect(mergeSeries(series(3), [])).toHaveLength(3)
  })

  it('stores and reads a series in IndexedDB', async () => {
    await writeSeries('test|H1', { ...v, candles: series(3) })
    const got = await readSeries('test|H1')
    expect(got?.candles).toHaveLength(3)
    expect(got?.syncedAt).toBe('s1')
  })
})
