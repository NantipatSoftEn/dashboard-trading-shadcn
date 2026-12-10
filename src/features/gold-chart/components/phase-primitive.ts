import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts'
import {
  phaseColor,
  phaseSegments,
  type PhaseBox,
  type PhaseResult,
} from '../lib/phases'

type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]
type Segment = ReturnType<typeof phaseSegments>[number]

const BAND_ALPHA = 0.12
const BOX_ALPHA = 0.55

function withAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * Draws the price delivery phases behind the candles: a full-height band per
 * run of bars, plus the consolidation ranges with a dashed equilibrium line.
 * Bar index = logical index, as in CandleChart.
 */
export class PhasePrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null
  private series: ISeriesApi<SeriesType, Time> | null = null
  private requestUpdate: (() => void) | null = null
  private segments: Segment[] = []
  private boxes: PhaseBox[] = []
  private visible = true

  private readonly view: IPrimitivePaneView = {
    zOrder: () => 'bottom',
    renderer: () => (this.visible ? this.renderer : null),
  }

  private readonly renderer: IPrimitivePaneRenderer = {
    draw: () => {},
    drawBackground: (target: CanvasTarget) => this.paint(target),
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

  paneViews() {
    return [this.view]
  }

  setData(result: PhaseResult | null) {
    this.segments = result ? phaseSegments(result.bars) : []
    this.boxes = result?.boxes ?? []
    this.requestUpdate?.()
  }

  setVisible(visible: boolean) {
    this.visible = visible
    this.requestUpdate?.()
  }

  private paint(target: CanvasTarget) {
    const chart = this.chart
    const series = this.series
    if (!chart || !series || !this.segments.length) return
    const ts = chart.timeScale()
    const range = ts.getVisibleLogicalRange()
    if (!range) return
    const half = ts.options().barSpacing / 2
    const x = (i: number) => ts.logicalToCoordinate(i as never)

    target.useBitmapCoordinateSpace(
      ({
        context: ctx,
        horizontalPixelRatio: hr,
        verticalPixelRatio: vr,
        bitmapSize,
      }) => {
        const from = Math.floor(range.from) - 1
        const to = Math.ceil(range.to) + 1

        for (const seg of this.segments) {
          if (seg.to < from || seg.from > to) continue
          const x1 = x(Math.max(seg.from, from))
          const x2 = x(Math.min(seg.to, to))
          if (x1 === null || x2 === null) continue
          const left = Math.round((x1 - half) * hr)
          const right = Math.round((x2 + half) * hr)
          ctx.fillStyle = withAlpha(phaseColor(seg.bar), BAND_ALPHA)
          ctx.fillRect(left, 0, right - left, bitmapSize.height)
        }

        const grey = phaseColor({ phase: 'consolidation', dir: 0 })
        for (const box of this.boxes) {
          if (box.to < from || box.from > to) continue
          const x1 = x(Math.max(box.from, from))
          const x2 = x(Math.min(box.to, to))
          const yHigh = series.priceToCoordinate(box.high)
          const yLow = series.priceToCoordinate(box.low)
          const yEq = series.priceToCoordinate(box.eq)
          if (x1 === null || x2 === null || yHigh === null || yLow === null)
            continue
          const left = Math.round((x1 - half) * hr)
          const right = Math.round((x2 + half) * hr)
          ctx.lineWidth = Math.max(1, Math.round(hr))
          ctx.strokeStyle = withAlpha(grey, BOX_ALPHA)
          ctx.setLineDash([])
          ctx.strokeRect(
            left,
            Math.round(yHigh * vr),
            right - left,
            Math.round((yLow - yHigh) * vr)
          )
          if (yEq !== null) {
            const y = Math.round(yEq * vr) + 0.5
            ctx.setLineDash([4 * hr, 3 * hr])
            ctx.beginPath()
            ctx.moveTo(left, y)
            ctx.lineTo(right, y)
            ctx.stroke()
            ctx.setLineDash([])
          }
        }
      }
    )
  }
}
