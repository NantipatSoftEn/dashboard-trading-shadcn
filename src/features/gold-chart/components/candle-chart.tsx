import { useEffect, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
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
import { type CandleRow, isIntraday, type Timeframe } from '../lib/candles'
import { type PhaseResult } from '../lib/phases'
import { type VwapBand, type VwapPoint } from '../lib/vwap'
import { PhasePrimitive } from './phase-primitive'
import { VwapPrimitive } from './vwap-primitive'

const UP = '#16a34a'
const DOWN = '#dc2626'
const INITIAL_BARS = 150

export type ChartMarker = SeriesMarker<Time>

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
  selectedIndex: number | null
  /** Set when the table asked to show a bar, so the chart scrolls to it */
  scrollTo: { index: number; nonce: number } | null
  onSelect: (index: number) => void
  onVisibleRange: (range: [number, number]) => void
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
  selectedIndex,
  scrollTo,
  onSelect,
  onVisibleRange,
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
  const shownKey = useRef<string | null>(null)
  const callbacks = useRef({ onSelect, onVisibleRange, length: rows.length })
  useEffect(() => {
    callbacks.current = { onSelect, onVisibleRange, length: rows.length }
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

    chart.subscribeClick((p) => {
      if (p.logical === undefined || p.logical === null) return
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
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
      markersRef.current = null
      phasesRef.current = null
      vwapRef.current = null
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
    })
    seriesRef.current?.applyOptions({
      priceFormat: { type: 'price', precision: digits, minMove: point },
    })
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
      chart.timeScale().setVisibleLogicalRange({
        from: rows.length - INITIAL_BARS,
        to: rows.length + 5,
      })
    }
  }, [rows, viewKey])

  useEffect(() => {
    phasesRef.current?.setData(phases)
  }, [phases])
  useEffect(() => {
    phasesRef.current?.setVisible(showPhases)
  }, [showPhases])

  useEffect(() => {
    vwapRef.current?.setData(vwap?.points ?? [], vwap?.bands ?? [], !!vwap)
  }, [vwap])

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
