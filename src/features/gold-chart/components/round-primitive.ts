import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts'
import {
  type RoundLevel,
  roundLevels,
  type RoundTier,
} from '../lib/round-numbers'

type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]

export const ROUND_COLOR = '#a855f7'
/** Rounder levels are thicker and stronger */
const TIER_STYLE: Record<
  RoundTier,
  { alpha: number; width: number; dash: number[] }
> = {
  0: { alpha: 0.75, width: 2, dash: [] },
  1: { alpha: 0.5, width: 1, dash: [] },
  2: { alpha: 0.35, width: 1, dash: [4, 4] },
}

function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * Horizontal lines at round prices across the visible price range, each with
 * a label on the price scale. The levels follow zoom and scroll.
 */
export class RoundPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null
  private series: ISeriesApi<SeriesType, Time> | null = null
  private requestUpdate: (() => void) | null = null
  private step = 50
  private visible = false
  private digits = 2
  private levels: RoundLevel[] = []
  private axisViews: ISeriesPrimitiveAxisView[] = []
  /** Step actually drawn (wider than chosen when zoomed far out) */
  shownStep = 50
  onStepChange: ((step: number) => void) | null = null

  private readonly view: IPrimitivePaneView = {
    zOrder: () => 'bottom',
    renderer: () => (this.visible ? this.renderer : null),
  }

  private readonly renderer: IPrimitivePaneRenderer = {
    draw: (target: CanvasTarget) => this.paint(target),
  }

  attached(param: SeriesAttachedParameter<Time>) {
    this.chart = param.chart
    this.series = param.series
    this.requestUpdate = param.requestUpdate
  }

  detached() {
    this.chart = null
    this.series = null
    this.requestUpdate = null
  }

  setOptions(visible: boolean, step: number, digits: number) {
    this.visible = visible
    this.step = step
    this.digits = digits
    this.requestUpdate?.()
  }

  updateAllViews() {
    const chart = this.chart
    const series = this.series
    if (!this.visible || !chart || !series) {
      this.levels = []
      this.axisViews = []
      return
    }
    const h = chart.paneSize().height
    const top = series.coordinateToPrice(0)
    const bottom = series.coordinateToPrice(h)
    if (top === null || bottom === null) {
      this.levels = []
      this.axisViews = []
      return
    }
    const { step, levels } = roundLevels(
      Math.min(top, bottom),
      Math.max(top, bottom),
      this.step
    )
    if (step !== this.shownStep) {
      this.shownStep = step
      this.onStepChange?.(step)
    }
    this.levels = levels
    this.axisViews = levels.map((l) => {
      const y = series.priceToCoordinate(l.price) ?? -100
      const text = l.price.toLocaleString('en-US', {
        minimumFractionDigits: Math.min(this.digits, 2),
        maximumFractionDigits: Math.min(this.digits, 2),
      })
      return {
        coordinate: () => y,
        text: () => text,
        textColor: () => '#ffffff',
        backColor: () => rgba(ROUND_COLOR, l.tier === 0 ? 1 : 0.7),
        tickVisible: () => false,
      }
    })
  }

  paneViews() {
    return [this.view]
  }

  priceAxisViews() {
    return this.axisViews
  }

  private paint(target: CanvasTarget) {
    const series = this.series
    if (!series || !this.levels.length) return
    target.useBitmapCoordinateSpace(
      ({
        context: ctx,
        bitmapSize,
        horizontalPixelRatio: hr,
        verticalPixelRatio: vr,
      }) => {
        for (const l of this.levels) {
          const c = series.priceToCoordinate(l.price)
          if (c === null) continue
          const st = TIER_STYLE[l.tier]
          const w = Math.max(1, Math.round(st.width * hr))
          const y = Math.round(c * vr) + (w % 2 ? 0.5 : 0)
          ctx.strokeStyle = rgba(ROUND_COLOR, st.alpha)
          ctx.lineWidth = w
          ctx.setLineDash(st.dash.map((d) => d * hr))
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(bitmapSize.width, y)
          ctx.stroke()
        }
        ctx.setLineDash([])
      }
    )
  }
}
