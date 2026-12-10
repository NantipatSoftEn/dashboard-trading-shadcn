import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { tradingDb } from '@/lib/supabase'
import {
  cachePlan,
  type CacheVersion,
  mergeSeries,
  readSeries,
  writeSeries,
} from '../lib/candle-cache'
import {
  type Candle,
  type CandleTuple,
  fromTuple,
  type Timeframe,
} from '../lib/candles'

/** trading.price_source: the account and symbol mt5-sync pulls candles from. */
export type PriceSource = {
  account_login: number | null
  /** Symbol set on the website; null = mt5-sync finds it */
  symbol: string | null
  /** Symbol mt5-sync actually used */
  resolved_symbol: string | null
  digits: number | null
  point: number | null
  synced_at: string | null
  sync_error: string | null
  /** When mt5-sync last pulled a timeframe from scratch (browser cache must reload) */
  candles_reset_at: string | null
}

async function fetchPriceSource(): Promise<PriceSource | null> {
  const { data, error } = await tradingDb
    .from('price_source')
    .select(
      'account_login, symbol, resolved_symbol, digits, point, synced_at, sync_error, candles_reset_at'
    )
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    ...data,
    account_login:
      data.account_login === null ? null : Number(data.account_login),
    digits: data.digits === null ? null : Number(data.digits),
    point: data.point === null ? null : Number(data.point),
  } as PriceSource
}

export function usePriceSource() {
  return useQuery({
    queryKey: ['trading', 'price-source'],
    queryFn: fetchPriceSource,
  })
}

export function useSavePriceSource() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      account_login: number | null
      symbol: string | null
    }) => {
      const { error } = await tradingDb.from('price_source').upsert({
        id: 1,
        account_login: v.account_login,
        symbol: v.symbol,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['trading', 'price-source'] }),
  })
}

async function rpcSeries(
  fn: string,
  args: Record<string, unknown>
): Promise<CandleTuple[]> {
  const { data, error } = await tradingDb.rpc(fn, args)
  if (error) throw error
  return (data ?? []) as CandleTuple[]
}

/**
 * Bars of one timeframe, oldest first. Uses the browser cache and downloads only what
 * changed since the last sync (see lib/candle-cache.ts).
 */
async function fetchCandles(
  symbol: string,
  tf: Timeframe,
  version: CacheVersion
): Promise<Candle[]> {
  const key = `${symbol}|${tf}`
  const cached = await readSeries(key)
  const plan = cachePlan(cached, version)
  let series: CandleTuple[]
  if (plan.kind === 'hit') {
    series = cached!.candles
  } else {
    series =
      plan.kind === 'since'
        ? mergeSeries(
            cached!.candles,
            await rpcSeries('candle_series_after', {
              p_symbol: symbol,
              p_timeframe: tf,
              p_from_server: plan.from,
            })
          )
        : await rpcSeries('candle_series', {
            p_symbol: symbol,
            p_timeframe: tf,
          })
    await writeSeries(key, { ...version, candles: series })
  }
  return series.map(fromTuple)
}

/** Every stored bar of one timeframe, oldest first. */
export function useCandles(
  symbol: string | null,
  tf: Timeframe,
  version: CacheVersion
) {
  return useQuery({
    queryKey: ['trading', 'candles', symbol, tf, version],
    queryFn: () => fetchCandles(symbol!, tf, version),
    enabled: !!symbol,
    // Keyed by the sync time, so a cached result never goes stale
    staleTime: Infinity,
  })
}
