import { useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { tradingDb } from '@/lib/supabase'
import {
  DRAWING_COLORS,
  type Drawing,
  type DrawingColor,
  type DrawingKind,
  type DrawingPoint,
} from '../lib/drawings'

type DrawingRow = {
  id: string
  symbol: string
  kind: DrawingKind
  points: DrawingPoint[]
  color: string
  extend_right: boolean
}

function fromRow(r: DrawingRow): Drawing {
  return {
    id: r.id,
    symbol: r.symbol,
    kind: r.kind,
    points: (r.points ?? []).map((p) => ({ t: Number(p.t), p: Number(p.p) })),
    color: (DRAWING_COLORS as readonly string[]).includes(r.color)
      ? (r.color as DrawingColor)
      : 'other',
    extendRight: !!r.extend_right,
  }
}

function toRow(d: Drawing) {
  return {
    id: d.id,
    symbol: d.symbol,
    kind: d.kind,
    points: d.points,
    color: d.color,
    extend_right: d.extendRight,
    updated_at: new Date().toISOString(),
  }
}

async function fetchDrawings(symbol: string): Promise<Drawing[]> {
  const { data, error } = await tradingDb
    .from('drawings')
    .select('id, symbol, kind, points, color, extend_right')
    .eq('symbol', symbol)
    .order('created_at')
  if (error) throw error
  return (data as DrawingRow[]).map(fromRow)
}

function failed(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error)
  toast.error(`บันทึกเส้นไม่สำเร็จ: ${msg}`)
}

/**
 * Lines drawn on /gold-chart for one symbol (trading.drawings). Changes show at
 * once and are saved in the background; a failed save reloads from the server.
 */
export function useDrawings(symbol: string | null) {
  const qc = useQueryClient()
  const key = useMemo(() => ['trading', 'drawings', symbol], [symbol])
  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchDrawings(symbol!),
    enabled: !!symbol,
  })

  const setLocal = useCallback(
    (fn: (list: Drawing[]) => Drawing[]) =>
      qc.setQueryData<Drawing[]>(key, (old) => fn(old ?? [])),
    [qc, key]
  )
  const run = useCallback(
    async (op: () => PromiseLike<{ error: unknown }>) => {
      const { error } = await op()
      if (error) {
        failed(error)
        qc.invalidateQueries({ queryKey: key })
      }
    },
    [qc, key]
  )

  const save = useCallback(
    (d: Drawing) => {
      setLocal((list) =>
        list.some((x) => x.id === d.id)
          ? list.map((x) => (x.id === d.id ? d : x))
          : [...list, d]
      )
      void run(() => tradingDb.from('drawings').upsert(toRow(d)))
    },
    [setLocal, run]
  )

  const remove = useCallback(
    (id: string) => {
      setLocal((list) => list.filter((x) => x.id !== id))
      void run(() => tradingDb.from('drawings').delete().eq('id', id))
    },
    [setLocal, run]
  )

  const clear = useCallback(() => {
    if (!symbol) return
    setLocal(() => [])
    void run(() => tradingDb.from('drawings').delete().eq('symbol', symbol))
  }, [symbol, setLocal, run])

  return {
    drawings: query.data ?? [],
    isError: query.isError,
    save,
    remove,
    clear,
  }
}
