import type {
  IChartApi,
  ISeriesApi,
  SeriesType,
  Time,
} from 'lightweight-charts'
import { type CandleRow, type Timeframe } from '../lib/candles'
import {
  type Drawing,
  type DrawingColor,
  type DrawingPoint,
  type DrawingTool,
  type Hit,
  hitTest,
  logicalOfTime,
  magnetPrice,
  type Px,
  timeOfLogical,
} from '../lib/drawings'
import { type DrawingPrimitive } from './drawing-primitive'

/** What the page passes to the chart for drawing */
export type DrawingLayer = {
  symbol: string
  items: Drawing[]
  selectedId: string | null
  tool: DrawingTool
  magnet: boolean
  /** Colour of a new line */
  color: DrawingColor
  onSave: (d: Drawing) => void
  onSelect: (id: string | null) => void
  /** A line was finished: go back to the cursor */
  onToolDone: () => void
}

export type InteractionState = {
  layer: DrawingLayer | null
  rows: CandleRow[]
  utcs: number[]
  tf: Timeframe
}

/** Pointer within this many pixels of a candle's OHLC sticks to it */
const MAGNET_PX = 40
/** Pointer moved this far = a drag, not a click */
const DRAG_PX = 5

type Drag = {
  drawing: Drawing
  hit: Hit
  start: Px
  startL: number
  startP: number
  moved: boolean
  current: Drawing
}

type Draft = {
  drawing: Drawing
  down: Px
  /** first: button still down after the first point; waiting: for the second */
  phase: 'first' | 'waiting' | 'second'
}

/**
 * Mouse and touch handling for drawing, selecting, dragging lines. While the
 * pointer works on a line, the chart's own pan, zoom and bar click are held
 * back. Returns a cleanup function.
 */
export function attachDrawingInteraction(opts: {
  container: HTMLDivElement
  chart: IChartApi
  series: ISeriesApi<SeriesType, Time>
  primitive: DrawingPrimitive
  getState: () => InteractionState
  /** Show a line being drawn or dragged in place of the saved one */
  setPreview: (d: Drawing | null) => void
}) {
  const { container, chart, series, primitive, getState, setPreview } = opts
  let drag: Drag | null = null
  let draft: Draft | null = null
  /** Hold back the chart's own mouse/touch events until this time */
  let swallowUntil = 0
  let swallowing = false

  const local = (e: { clientX: number; clientY: number }): Px => {
    const r = container.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const inPane = (p: Px) =>
    p.x >= 0 &&
    p.y >= 0 &&
    p.x <= chart.timeScale().width() &&
    p.y <= chart.paneSize().height

  const toData = (p: Px, magnet: boolean): DrawingPoint => {
    const { rows, utcs, tf } = getState()
    const l = Math.round(chart.timeScale().coordinateToLogical(p.x) ?? 0)
    let price = series.coordinateToPrice(p.y) ?? 0
    const bar = rows[l]
    if (magnet && bar) {
      price =
        magnetPrice(bar, p.y, (v) => series.priceToCoordinate(v), MAGNET_PX) ??
        price
    }
    return { t: timeOfLogical(utcs, tf, l), p: price }
  }

  const newDrawing = (
    layer: DrawingLayer,
    kind: Drawing['kind'],
    pts: DrawingPoint[]
  ): Drawing => ({
    id: crypto.randomUUID(),
    symbol: layer.symbol,
    kind,
    points: pts,
    color: layer.color,
    extendRight: false,
  })

  const finishDraft = () => {
    const layer = getState().layer
    if (!draft || !layer) return
    const d = draft.drawing
    draft = null
    layer.onSave(d)
    layer.onSelect(d.id)
    layer.onToolDone()
  }

  const hitAt = (p: Px, touch: boolean) => {
    const layer = getState().layer
    if (!layer) return null
    const tol = touch ? 12 : 6
    const width = chart.timeScale().width()
    const all = primitive.geometries()
    for (let i = all.length - 1; i >= 0; i--) {
      const { drawing, g } = all[i]
      if (!g) continue
      const hit = hitTest(g, p, width, tol, drawing.id === layer.selectedId)
      if (hit !== null) return { drawing, hit }
    }
    return null
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const { layer } = getState()
    if (!layer) return
    const p = local(e)
    if (!inPane(p)) return
    const touch = e.pointerType !== 'mouse'

    if (layer.tool !== 'cursor') {
      swallowing = true
      const pt = toData(p, layer.magnet)
      if (layer.tool === 'hline') {
        draft = {
          drawing: newDrawing(layer, 'hline', [pt]),
          down: p,
          phase: 'second',
        }
      } else if (!draft) {
        draft = {
          drawing: newDrawing(layer, layer.tool, [pt, pt]),
          down: p,
          phase: 'first',
        }
      } else {
        draft.drawing = {
          ...draft.drawing,
          points: [draft.drawing.points[0], pt],
        }
        draft.phase = 'second'
      }
      setPreview(draft.drawing)
      return
    }

    const found = hitAt(p, touch)
    if (!found) {
      if (layer.selectedId) layer.onSelect(null)
      return
    }
    swallowing = true
    layer.onSelect(found.drawing.id)
    drag = {
      drawing: found.drawing,
      hit: found.hit,
      start: p,
      startL: chart.timeScale().coordinateToLogical(p.x) ?? 0,
      startP: series.coordinateToPrice(p.y) ?? 0,
      moved: false,
      current: found.drawing,
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    const st = getState()
    const layer = st.layer
    if (!layer) return
    const p = local(e)
    if (drag) {
      if (
        !drag.moved &&
        Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < DRAG_PX
      )
        return
      drag.moved = true
      const d = drag.drawing
      let points: DrawingPoint[]
      if (drag.hit === 'body') {
        const l = chart.timeScale().coordinateToLogical(p.x) ?? drag.startL
        const dl = Math.round(l - drag.startL)
        const dp = (series.coordinateToPrice(p.y) ?? drag.startP) - drag.startP
        points = d.points.map((pt) => ({
          t:
            d.kind === 'hline'
              ? pt.t
              : timeOfLogical(
                  st.utcs,
                  st.tf,
                  logicalOfTime(st.utcs, st.tf, pt.t) + dl
                ),
          p: pt.p + dp,
        }))
      } else {
        points = [...d.points]
        points[drag.hit] = toData(p, layer.magnet)
      }
      drag.current = { ...d, points }
      setPreview(drag.current)
      e.preventDefault()
      return
    }
    if (draft && draft.drawing.kind !== 'hline') {
      // mouse hover after the first click, or a finger dragging out the line
      if (draft.phase === 'waiting' || draft.phase === 'first') {
        draft.drawing = {
          ...draft.drawing,
          points: [draft.drawing.points[0], toData(p, layer.magnet)],
        }
        setPreview(draft.drawing)
      }
      return
    }
    // hover cursor
    if (e.pointerType === 'mouse' && inPane(p)) {
      if (layer.tool !== 'cursor') container.style.cursor = 'crosshair'
      else container.style.cursor = hitAt(p, false) ? 'pointer' : ''
    }
  }

  const endSwallow = () => {
    swallowing = false
    swallowUntil = Date.now() + 350
  }

  const onPointerUp = (e: PointerEvent) => {
    const layer = getState().layer
    if (drag) {
      if (drag.moved && layer) layer.onSave(drag.current)
      else setPreview(null)
      drag = null
      endSwallow()
      return
    }
    if (draft) {
      const p = local(e)
      if (draft.phase === 'first') {
        // dragged out in one go, or a click that waits for the second point
        if (Math.hypot(p.x - draft.down.x, p.y - draft.down.y) > DRAG_PX * 2)
          finishDraft()
        else draft.phase = 'waiting'
      } else if (draft.phase === 'second') {
        finishDraft()
      }
      endSwallow()
    }
  }

  /** Keep the chart from panning or picking a bar while a line is worked on */
  const block = (e: Event) => {
    if (!swallowing && Date.now() > swallowUntil) return
    e.stopPropagation()
    if (e.type.startsWith('touch') && e.cancelable) e.preventDefault()
  }

  container.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('pointermove', onPointerMove, { passive: false })
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  const blocked = [
    'mousedown',
    'mouseup',
    'touchstart',
    'touchmove',
    'touchend',
    'click',
    'dblclick',
  ] as const
  for (const t of blocked)
    container.addEventListener(t, block, { capture: true, passive: false })

  return {
    /** Drop a half-drawn line (tool changed, Escape) */
    cancelDraft() {
      if (!draft) return
      draft = null
      setPreview(null)
    },
    /** True while a line is being drawn or dragged, or just was */
    busy: () => swallowing || drag !== null || Date.now() <= swallowUntil,
    dispose() {
      container.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      for (const t of blocked) container.removeEventListener(t, block, true)
    },
  }
}
