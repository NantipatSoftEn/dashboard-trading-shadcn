/**
 * Candles kept in the browser (IndexedDB) so /gold-chart downloads each bar once.
 * Candles only change when mt5-sync runs, so a cached series is reused until
 * trading.price_source.synced_at changes; then only the newest bars are fetched.
 * When mt5-sync pulled a timeframe from scratch (candles_reset_at changed) the whole
 * series is downloaded again.
 */
import { type CandleTuple } from './candles'

export type CacheVersion = {
  syncedAt: string | null
  resetAt: string | null
}

export type CachedSeries = CacheVersion & { candles: CandleTuple[] }

/** Bars before the last cached one to fetch again: mt5-sync rewrites the newest bars. */
export const REFETCH_BARS = 5

const DB_NAME = 'gold-chart'
const STORE = 'candles'

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1)
        req.onupgradeneeded = () => req.result.createObjectStore(STORE)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(null)
      } catch {
        resolve(null) // e.g. storage blocked: work without a cache
      }
    })
  }
  return dbPromise
}

export async function readSeries(key: string): Promise<CachedSeries | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE).objectStore(STORE).get(key)
      req.onsuccess = () => resolve((req.result as CachedSeries) ?? null)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function writeSeries(key: string, value: CachedSeries) {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(value, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

/** Server time (epoch s) to fetch from, so the newest cached bars get refreshed. */
export function refetchFrom(candles: CandleTuple[]) {
  if (!candles.length) return null
  return candles[Math.max(0, candles.length - REFETCH_BARS)][1]
}

/** Cached bars before the first fresh bar, then the fresh bars. */
export function mergeSeries(cached: CandleTuple[], fresh: CandleTuple[]) {
  if (!fresh.length) return cached
  const from = fresh[0][1]
  return [...cached.filter((c) => c[1] < from), ...fresh]
}

/** What to do with what is cached for this version of the data. */
export function cachePlan(
  cached: CachedSeries | null,
  version: CacheVersion
): { kind: 'hit' } | { kind: 'full' } | { kind: 'since'; from: number } {
  if (!cached || cached.resetAt !== version.resetAt) return { kind: 'full' }
  if (cached.syncedAt === version.syncedAt) return { kind: 'hit' }
  const from = refetchFrom(cached.candles)
  return from === null ? { kind: 'full' } : { kind: 'since', from }
}
