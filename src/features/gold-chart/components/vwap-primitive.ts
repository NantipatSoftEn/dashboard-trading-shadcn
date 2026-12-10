import type {
  AutoscaleInfo,
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  Logical,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts'
import { type VwapBand, type VwapPoint } from '../lib/vwap'

type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]

export const VWAP_COLOR = '#2563eb'
const BAND_COLOR = '#71717a'
/** Band lines fade as they get further from the VWAP */
const BAND_ALPHA: Record<VwapBand, number> = { 1: 0.85, 2: 0.6, 3: 0.4 }
const FILL_ALPHA = 0.07

function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * Draws the VWAP and its ±SD bands over the candles, broken at each period
 * start, with a faint fill between ±1 SD. Bar index = logical index.
 */
export class VwapPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null
  private series: ISeriesApi<SeriesType, Time> | null = null
  private requestUpdate: (() => void) | null = null
  private points: VwapPoint[] = []
  private bands: VwapBand[] = []
  private visible = false

  private readonly view: IPrimitivePaneView = {
    zOrder: () => 'normal',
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

  paneViews() {
    return [this.view]
  }

  setData(points: VwapPoint[], bands: VwapBand[], visible: boolean) {
    this.points = points
    this.bands = [...bands].sort((a, b) => a - b)
    this.visible = visible && points.length > 0
    this.requestUpdate?.()
  }

  /** Keep the drawn lines inside the price scale. */
  autoscaleInfo(from: Logical, to: Logical): AutoscaleInfo | null {
    if (!this.visible) return null
    const k = this.bands[this.bands.length - 1] ?? 0
    let min = Infinity
    let max = -Infinity
    const a = Math.max(0, Math.floor(from))
    const b = Math.min(this.points.length - 1, Math.ceil(to))
    for (let i = a; i <= b; i++) {
      const p = this.points[i]
      min = Math.min(min, p.vwap - k * p.sd)
      max = Math.max(max, p.vwap + k * p.sd)
    }
    if (!Number.isFinite(min)) return null
    return { priceRange: { minValue: min, maxValue: max } }
  }

  private paint(target: CanvasTarget) {
    const chart = this.chart
    const series = this.series
    if (!chart || !series || !this.points.length) return
    const ts = chart.timeScale()
    const range = ts.getVisibleLogicalRange()
    if (!range) return
    const pts = this.points
    const from = Math.max(0, Math.floor(range.from) - 1)
    const to = Math.min(pts.length - 1, Math.ceil(range.to) + 1)
    if (from > to) return

    target.useBitmapCoordinateSpace(
      ({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
        const xs: (number | null)[] = []
        for (let i = from; i <= to; i++) {
          const x = ts.logicalToCoordinate(i as Logical)
          xs.push(x === null ? null : x * hr)
        }
        const y = (price: number) => {
          const c = series.priceToCoordinate(price)
          return c === null ? null : c * vr
        }

        /** Runs of bars in one period, clipped to the visible range */
        const runs: [number, number][] = []
        let runStart = from
        for (let i = from + 1; i <= to + 1; i++) {
          if (i > to || pts[i].start !== pts[runStart].start) {
            runs.push([runStart, i - 1])
            runStart = i
          }
        }

        const line = (offset: (p: VwapPoint) => number) => {
          for (const [a, b] of runs) {
            ctx.beginPath()
            let started = false
            for (let i = a; i <= b; i++) {
              const x = xs[i - from]
              const yy = y(pts[i].vwap + offset(pts[i]))
              if (x === null || yy === null) continue
              if (started) ctx.lineTo(x, yy)
              else ctx.moveTo(x, yy)
              started = true
            }
            ctx.stroke()
          }
        }

        // Faint fill between ±1 SD
        if (this.bands.includes(1)) {
          ctx.fillStyle = rgba(BAND_COLOR, FILL_ALPHA)
          for (const [a, b] of runs) {
            if (b <= a) continue
            ctx.beginPath()
            let started = false
            for (let i = a; i <= b; i++) {
              const x = xs[i - from]
              const yy = y(pts[i].vwap + pts[i].sd)
              if (x === null || yy === null) continue
              if (started) ctx.lineTo(x, yy)
              else ctx.moveTo(x, yy)
              started = true
            }
            for (let i = b; i >= a; i--) {
              const x = xs[i - from]
              const yy = y(pts[i].vwap - pts[i].sd)
              if (x === null || yy === null) continue
              ctx.lineTo(x, yy)
            }
            ctx.closePath()
            ctx.fill()
          }
        }

        ctx.lineJoin = 'round'
        for (const k of this.bands) {
          ctx.strokeStyle = rgba(BAND_COLOR, BAND_ALPHA[k])
          ctx.lineWidth = Math.max(1, Math.round(hr))
          ctx.setLineDash(k === 1 ? [] : [4 * hr, 3 * hr])
          line((p) => k * p.sd)
          line((p) => -k * p.sd)
        }
        ctx.setLineDash([])
        ctx.strokeStyle = VWAP_COLOR
        ctx.lineWidth = Math.max(2, Math.round(2 * hr))
        line(() => 0)
      }
    )
  }
}
