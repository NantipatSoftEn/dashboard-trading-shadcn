import { useEffect, useMemo, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  LineSeries,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  LineStyle,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/theme-provider'
import {
  barWeekday,
  type CandleRow,
  chartTimeLabel,
  isIntraday,
  type Timeframe,
  WEEKDAY_SHORT,
} from '../lib/candles'
import { type Drawing, logicalOfTime } from '../lib/drawings'
import { type PhaseResult } from '../lib/phases'
import { type PathPoint } from '../lib/projection'
import { SD_BANDS, type SdBand, type SdPoint } from '../lib/sd-bands'
import { type VwapBand, type VwapPoint } from '../lib/vwap'
import { DayLabelPrimitive } from './day-label-primitive'
import {
  attachDrawingInteraction,
  type DrawingLayer,
  type InteractionState,
} from './drawing-interaction'
import { DrawingPrimitive } from './drawing-primitive'
import { PhasePrimitive } from './phase-primitive'
import { RoundPrimitive } from './round-primitive'
import { VwapPrimitive } from './vwap-primitive'

const UP = '#16a34a'
const DOWN = '#dc2626'
const INITIAL_BARS = 150
export const SD_COLOR = '#ea580c'
/** Band lines fade as they get further from the mean */
const SD_ALPHA: Record<SdBand, number> = { 1: 0.55, 2: 0.75, 3: 1 }

function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/** Line series keys of the SD overlay: the mean and ±k lines */
type SdLineKey = 'mean' | `${'+' | '-'}${SdBand}`
const SD_LINE_KEYS: SdLineKey[] = [
  'mean',
  ...SD_BANDS.flatMap((k) => [`+${k}`, `-${k}`] as SdLineKey[]),
]

export type ChartMarker = SeriesMarker<Time>

/** Faded ghost paths ahead of the last bar (see lib/projection.ts) */
export type ChartProjection = {
  up: PathPoint[]
  down: PathPoint[]
  upAlpha: number
  downAlpha: number
  upTitle: string
  downTitle: string
}

/** Horizontal price line with a label on the price scale */
export type ChartPriceLine = {
  price: number
  color: string
  title: string
  dashed?: boolean
}

type CandleChartProps = {
  rows: CandleRow[]
  tf: Timeframe
  digits: number
  point: number
  /** Resets the zoom when it changes (symbol + timeframe) */
  viewKey: string
  markers: ChartMarker[]
  priceLines?: ChartPriceLine[]
  /** Price delivery phases drawn behind the candles (null = none) */
  phases: PhaseResult | null
  showPhases: boolean
  /** VWAP per bar and the ±SD bands to draw (null = hidden) */
  vwap: { points: VwapPoint[]; bands: VwapBand[] } | null
  /** Moving average ± SD lines (null = hidden) */
  sd: { points: (SdPoint | null)[]; bands: SdBand[]; length: number } | null
  /** Round-number step in dollars (null = hidden) */
  roundStep: number | null
  /** The step actually drawn, which widens when zoomed far out */
  onRoundStep?: (step: number) => void
  selectedIndex: number | null
  /** Set when the table asked to show a bar, so the chart scrolls to it */
  scrollTo: { index: number; nonce: number } | null
  onSelect: (index: number) => void
  onVisibleRange: (range: [number, number]) => void
  /** D1 only: weekday letter under each bar while zoomed in */
  dayLabels?: boolean
  /** Ghost paths ahead of the last bar (null = hidden) */
  projection?: ChartProjection | null
  /** Hand-drawn lines and the drawing tools (null = none) */
  drawing?: DrawingLayer | null
  /** Size of the chart box (it fills it) */
  className?: string
}

/** Candlestick chart (TradingView Lightweight Charts). Bar index = logical index. */
export function CandleChart({
  rows,
  tf,
  digits,
  point,
  viewKey,
  markers,
  priceLines,
  phases,
  showPhases,
  vwap,
  sd,
  roundStep,
  onRoundStep,
  selectedIndex,
  scrollTo,
  onSelect,
  onVisibleRange,
  dayLabels = false,
  projection = null,
  drawing = null,
  className,
}: CandleChartProps) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const phasesRef = useRef<PhasePrimitive | null>(null)
  const vwapRef = useRef<VwapPrimitive | null>(null)
  const roundRef = useRef<RoundPrimitive | null>(null)
  const dayRef = useRef<DayLabelPrimitive | null>(null)
  const sdRef = useRef<Map<SdLineKey, ISeriesApi<'Line'>> | null>(null)
  const ghostRef = useRef<{
    up: ISeriesApi<'Line'>
    down: ISeriesApi<'Line'>
  } | null>(null)
  const shownKey = useRef<string | null>(null)
  const callbacks = useRef({ onSelect, onVisibleRange, length: rows.length })
  useEffect(() => {
    callbacks.current = { onSelect, onVisibleRange, length: rows.length }
  })

  // Drawing: saved lines, plus the one being drawn or dragged
  const drawRef = useRef<DrawingPrimitive | null>(null)
  const interactionRef = useRef<ReturnType<
    typeof attachDrawingInteraction
  > | null>(null)
  const previewRef = useRef<Drawing | null>(null)
  const utcs = useMemo(() => rows.map((r) => r.utc), [rows])
  const drawState = useRef<InteractionState>({
    layer: drawing,
    rows,
    utcs,
    tf,
  })
  const paintDrawings = useRef(() => {})
  const paint = () => {
    const prim = drawRef.current
    if (!prim) return
    const items = drawing?.items ?? []
    const preview = previewRef.current
    const list = preview
      ? items.some((d) => d.id === preview.id)
        ? items.map((d) => (d.id === preview.id ? preview : d))
        : [...items, preview]
      : items
    prim.setData({
      drawings: list,
      selectedId: drawing?.selectedId ?? null,
      dark,
      digits,
      toLogical: (t) => logicalOfTime(utcs, tf, t),
    })
  }
  useEffect(() => {
    drawState.current = { layer: drawing, rows, utcs, tf }
    paintDrawings.current = paint
  })

  // Create the chart once
  useEffect(() => {
    const chart = createChart(containerRef.current!, {
      autoSize: true,
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, rightOffset: 5 },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      borderUpColor: UP,
      borderDownColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
    })
    chartRef.current = chart
    seriesRef.current = series
    markersRef.current = createSeriesMarkers(series, [])
    const phasePrimitive = new PhasePrimitive()
    series.attachPrimitive(phasePrimitive)
    phasesRef.current = phasePrimitive
    const vwapPrimitive = new VwapPrimitive()
    series.attachPrimitive(vwapPrimitive)
    vwapRef.current = vwapPrimitive
    const roundPrimitive = new RoundPrimitive()
    series.attachPrimitive(roundPrimitive)
    roundRef.current = roundPrimitive
    const dayPrimitive = new DayLabelPrimitive()
    series.attachPrimitive(dayPrimitive)
    dayRef.current = dayPrimitive
    sdRef.current = new Map(
      SD_LINE_KEYS.map((key) => {
        const k = key === 'mean' ? 0 : (Number(key.slice(1)) as SdBand)
        return [
          key,
          chart.addSeries(LineSeries, {
            color: k ? rgba(SD_COLOR, SD_ALPHA[k]) : rgba(SD_COLOR, 0.5),
            lineWidth: k === 3 ? 2 : 1,
            lineStyle: k === 0 ? LineStyle.Dotted : LineStyle.Solid,
            title: key === 'mean' ? 'MA' : `${key}SD`,
            priceLineVisible: false,
            lastValueVisible: true,
            crosshairMarkerVisible: false,
            visible: false,
          }),
        ]
      })
    )

    const ghost = () =>
      chart.addSeries(LineSeries, {
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
        visible: false,
      })
    ghostRef.current = { up: ghost(), down: ghost() }

    const drawPrimitive = new DrawingPrimitive()
    series.attachPrimitive(drawPrimitive)
    drawRef.current = drawPrimitive
    interactionRef.current = attachDrawingInteraction({
      container: containerRef.current!,
      chart,
      series,
      primitive: drawPrimitive,
      getState: () => drawState.current,
      setPreview: (d) => {
        previewRef.current = d
        paintDrawings.current()
      },
    })

    chart.subscribeClick((p) => {
      if (p.logical === undefined || p.logical === null) return
      // a click that drew or moved a line does not pick a bar
      const layer = drawState.current.layer
      if (interactionRef.current?.busy()) return
      if (layer && layer.tool !== 'cursor') return
      const i = Math.round(p.logical)
      if (i >= 0 && i < callbacks.current.length) callbacks.current.onSelect(i)
    })
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r) return
      const last = callbacks.current.length - 1
      const from = Math.max(0, Math.ceil(r.from))
      const to = Math.min(last, Math.floor(r.to))
      if (to >= from) callbacks.current.onVisibleRange([from, to])
    })
    return () => {
      interactionRef.current?.dispose()
      interactionRef.current = null
      drawRef.current = null
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      markersRef.current = null
      phasesRef.current = null
      vwapRef.current = null
      roundRef.current = null
      dayRef.current = null
      sdRef.current = null
      ghostRef.current = null
    }
  }, [])

  // Colours follow the light/dark theme
  useEffect(() => {
    const text = dark ? '#a1a1aa' : '#52525b'
    const grid = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'
    chartRef.current?.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: text,
        fontFamily: 'inherit',
        attributionLogo: false,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
    })
  }, [dark])

  useEffect(() => {
    chartRef.current?.applyOptions({
      timeScale: { timeVisible: isIntraday(tf), secondsVisible: false },
      localization: {
        timeFormatter: (t: Time) => chartTimeLabel(t as number, tf),
      },
    })
    const priceFormat = {
      type: 'price' as const,
      precision: digits,
      minMove: point,
    }
    seriesRef.current?.applyOptions({ priceFormat })
    for (const line of sdRef.current?.values() ?? [])
      line.applyOptions({ priceFormat })
    ghostRef.current?.up.applyOptions({ priceFormat })
    ghostRef.current?.down.applyOptions({ priceFormat })
  }, [tf, digits, point])

  // Data; zoom to the latest bars when the symbol or timeframe changes
  useEffect(() => {
    const series = seriesRef.current
    const chart = chartRef.current
    if (!series || !chart) return
    series.setData(
      rows.map((r) => ({
        time: r.display as UTCTimestamp,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
      }))
    )
    if (shownKey.current !== viewKey && rows.length) {
      shownKey.current = viewKey
      // leave room for the ghost path when it is on
      const ahead = projection
        ? Math.min(40, Math.max(projection.up.length, projection.down.length))
        : 0
      chart.timeScale().setVisibleLogicalRange({
        from: rows.length - INITIAL_BARS,
        to: rows.length + 5 + ahead,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zoom only on data change
  }, [rows, viewKey])

  // Ghost paths: faded green (up) and red (down); weaker odds = fainter line
  useEffect(() => {
    const g = ghostRef.current
    if (!g) return
    for (const side of ['up', 'down'] as const) {
      const line = g[side]
      if (!projection) {
        line.applyOptions({ visible: false })
        line.setData([])
        continue
      }
      const alpha = side === 'up' ? projection.upAlpha : projection.downAlpha
      line.applyOptions({
        visible: true,
        color: rgba(side === 'up' ? UP : DOWN, alpha),
        title: side === 'up' ? projection.upTitle : projection.downTitle,
      })
      line.setData(
        projection[side].map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.value,
        }))
      )
    }
  }, [projection])

  useEffect(() => {
    phasesRef.current?.setData(phases)
  }, [phases])
  useEffect(() => {
    phasesRef.current?.setVisible(showPhases)
  }, [showPhases])

  // Weekday letters under D1 bars (Sunday stubs in grey)
  useEffect(() => {
    const on = dayLabels && tf === 'D1'
    dayRef.current?.setData(
      on
        ? rows.map((r) => {
            const wd = barWeekday(r.display)
            return {
              time: r.display,
              low: r.low,
              text: WEEKDAY_SHORT[wd],
              muted: wd === 0 || wd === 6,
            }
          })
        : [],
      on,
      dark ? '#d4d4d8' : '#3f3f46'
    )
  }, [rows, tf, dayLabels, dark])

  useEffect(() => {
    vwapRef.current?.setData(vwap?.points ?? [], vwap?.bands ?? [], !!vwap)
  }, [vwap])

  // Moving average ± SD: one line series per line so each has its axis label
  useEffect(() => {
    const lines = sdRef.current
    if (!lines) return
    for (const key of SD_LINE_KEYS) {
      const line = lines.get(key)!
      const k = key === 'mean' ? 0 : Number(key.slice(1))
      const sign = key.startsWith('-') ? -1 : 1
      const on = !!sd && (k === 0 || sd.bands.includes(k as SdBand))
      if (!on || !sd) {
        line.applyOptions({ visible: false })
        line.setData([])
        continue
      }
      line.applyOptions({
        visible: true,
        title: k === 0 ? `MA${sd.length}` : `${key}SD`,
      })
      line.setData(
        rows.map((r, i) => {
          const p = sd.points[i]
          const time = r.display as UTCTimestamp
          return p ? { time, value: p.mean + sign * k * p.sd } : { time }
        })
      )
    }
  }, [sd, rows])

  useEffect(() => {
    const prim = roundRef.current
    if (!prim) return
    prim.onStepChange = onRoundStep ?? null
    prim.setOptions(roundStep !== null, roundStep ?? 50, digits)
  }, [roundStep, digits, onRoundStep])

  // Trade arrows plus a marker on the selected bar
  useEffect(() => {
    const all = [...markers]
    const sel = selectedIndex === null ? undefined : rows[selectedIndex]
    if (sel) {
      all.push({
        time: sel.display as UTCTimestamp,
        position: 'aboveBar',
        shape: 'square',
        color: '#f59e0b',
        size: 0.6,
      })
    }
    all.sort((a, b) => (a.time as number) - (b.time as number))
    markersRef.current?.setMarkers(all)
  }, [markers, selectedIndex, rows])

  // Lines of the selected 8-rule setup (level, entry, SL, TP)
  const linesRef = useRef<IPriceLine[]>([])
  useEffect(() => {
    const series = seriesRef.current
    if (!series) return
    for (const l of linesRef.current) series.removePriceLine(l)
    linesRef.current = (priceLines ?? []).map((l) =>
      series.createPriceLine({
        price: l.price,
        color: l.color,
        title: l.title,
        lineWidth: 1,
        lineStyle: l.dashed ? LineStyle.Dashed : LineStyle.Solid,
        axisLabelVisible: true,
      })
    )
  }, [priceLines])

  // Saved lines changed: the dragged copy has been saved, drop it
  const items = drawing?.items
  useEffect(() => {
    previewRef.current = null
    paintDrawings.current()
  }, [items])
  useEffect(() => {
    paintDrawings.current()
  }, [drawing?.selectedId, dark, digits, utcs, tf])
  // Switching tool drops a half-drawn line
  const tool = drawing?.tool ?? 'cursor'
  useEffect(() => {
    interactionRef.current?.cancelDraft()
    if (containerRef.current) containerRef.current.style.cursor = ''
  }, [tool])

  // The table asked to show a bar: centre it, keep the zoom
  useEffect(() => {
    const chart = chartRef.current
    if (!scrollTo || !chart) return
    const ts = chart.timeScale()
    const r = ts.getVisibleLogicalRange()
    const width = r ? r.to - r.from : INITIAL_BARS
    ts.setVisibleLogicalRange({
      from: scrollTo.index - width / 2,
      to: scrollTo.index + width / 2,
    })
  }, [scrollTo])

  return <div ref={containerRef} className={cn('w-full', className)} />
}
