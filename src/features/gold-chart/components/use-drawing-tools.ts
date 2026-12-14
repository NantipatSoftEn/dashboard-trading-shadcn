import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDrawings } from '../data/drawings'
import { type Timeframe } from '../lib/candles'
import { defaultDrawingColor, type DrawingTool } from '../lib/drawings'
import { type DrawingLayer } from './drawing-interaction'

const MAGNET_KEY = 'gold-chart.drawing-magnet'

/** Drawing state for /gold-chart: saved lines, tool, magnet, selection. */
export function useDrawingTools(symbol: string | null, tf: Timeframe) {
  const store = useDrawings(symbol)
  const [tool, setTool] = useState<DrawingTool>('cursor')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [magnet, setMagnetState] = useState(
    () => localStorage.getItem(MAGNET_KEY) !== '0'
  )
  const setMagnet = useCallback((on: boolean) => {
    setMagnetState(on)
    localStorage.setItem(MAGNET_KEY, on ? '1' : '0')
  }, [])
  const selected = store.drawings.find((d) => d.id === selectedId) ?? null
  const { remove } = store

  // Delete removes the selected line, Escape drops the tool or the selection
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.isContentEditable)
      )
        return
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault()
        remove(selectedId)
        setSelectedId(null)
      } else if (e.key === 'Escape') {
        setTool('cursor')
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId, remove])

  const layer = useMemo<DrawingLayer | null>(
    () =>
      symbol
        ? {
            symbol,
            items: store.drawings,
            selectedId,
            tool,
            magnet,
            color: defaultDrawingColor(tf),
            onSave: store.save,
            onSelect: setSelectedId,
            onToolDone: () => setTool('cursor'),
          }
        : null,
    [symbol, store.drawings, store.save, selectedId, tool, magnet, tf]
  )

  return {
    layer,
    tool,
    setTool,
    magnet,
    setMagnet,
    selected,
    count: store.drawings.length,
    save: store.save,
    remove: (id: string) => {
      remove(id)
      setSelectedId(null)
    },
    clear: () => {
      store.clear()
      setSelectedId(null)
    },
  }
}

export type DrawingTools = ReturnType<typeof useDrawingTools>
