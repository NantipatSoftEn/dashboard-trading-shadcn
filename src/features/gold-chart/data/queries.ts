import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { tradingDb } from '@/lib/supabase'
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
}

async function fetchPriceSource(): Promise<PriceSource | null> {
  const { data, error } = await tradingDb
    .from('price_source')
    .select(
      'account_login, symbol, resolved_symbol, digits, point, synced_at, sync_error'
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

async function fetchCandles(symbol: string, tf: Timeframe): Promise<Candle[]> {
  const { data, error } = await tradingDb.rpc('candle_series', {
    p_symbol: symbol,
    p_timeframe: tf,
  })
  if (error) throw error
  return ((data ?? []) as CandleTuple[]).map(fromTuple)
}

/** Every stored bar of one timeframe, oldest first. */
export function useCandles(symbol: string | null, tf: Timeframe) {
  return useQuery({
    queryKey: ['trading', 'candles', symbol, tf],
    queryFn: () => fetchCandles(symbol!, tf),
    enabled: !!symbol,
    staleTime: 5 * 60 * 1000,
  })
}
