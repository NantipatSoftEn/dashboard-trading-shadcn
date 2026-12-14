import type {
  IChartApiBase,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesApi,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  Logical,
  SeriesAttachedParameter,
  SeriesType,
  Time,
} from 'lightweight-charts'
import {
  type Drawing,
  type DrawingGeometry,
  drawingColorHex,
  extendToRight,
  FIB_LEVELS,
  fibPrice,
} from '../lib/drawings'

type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]

function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/** Hand-drawn lines over the candles: horizontal, trendline, Fibonacci. */
export class DrawingPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null
  private series: ISeriesApi<SeriesType, Time> | null = null
  private requestUpdate: (() => void) | null = null
  private drawings: Drawing[] = []
  private selectedId: string | null = null
  private dark = false
  private digits = 2
  private toLogical: (t: number) => number = () => 0
  private axisViews: ISeriesPrimitiveAxisView[] = []

  private readonly view: IPrimitivePaneView = {
    zOrder: () => 'top',
    renderer: () => this.renderer,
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

  setData(v: {
    drawings: Drawing[]
    selectedId: string | null
    dark: boolean
    digits: number
    toLogical: (t: number) => number
  }) {
    this.drawings = v.drawings
    this.selectedId = v.selectedId
    this.dark = v.dark
    this.digits = v.digits
    this.toLogical = v.toLogical
    this.requestUpdate?.()
  }

  paneViews() {
    return [this.view]
  }

  priceAxisViews() {
    return this.axisViews
  }

  private fmt(p: number) {
    return p.toLocaleString('en-US', {
      minimumFractionDigits: this.digits,
      maximumFractionDigits: this.digits,
    })
  }

  /** Pixel geometry of one drawing (null while the chart is not ready) */
  geometry(d: Drawing): DrawingGeometry | null {
    const chart = this.chart
    const series = this.series
    if (!chart || !series) return null
    const ts = chart.timeScale()
    const pts = []
    for (const pt of d.points) {
      const x = ts.logicalToCoordinate(this.toLogical(pt.t) as Logical)
      const y = series.priceToCoordinate(pt.p)
      if (x === null || y === null) return null
      pts.push({ x, y })
    }
    const g: DrawingGeometry = { kind: d.kind, pts, extendRight: d.extendRight }
    if (d.kind === 'fib') {
      const [a, b] = d.points
      g.levels = FIB_LEVELS.map(
        (l) => series.priceToCoordinate(fibPrice(a.p, b.p, l.level)) ?? -1e6
      )
    }
    return g
  }

  /** Geometry of every drawing, topmost last */
  geometries() {
    return this.drawings.map((d) => ({ drawing: d, g: this.geometry(d) }))
  }

  updateAllViews() {
    const series = this.series
    if (!series) {
      this.axisViews = []
      return
    }
    // Price labels: every horizontal line, plus the points of the selected drawing
    const labels: { price: number; color: string }[] = []
    for (const d of this.drawings) {
      const color = drawingColorHex(d.color, this.dark)
      if (d.kind === 'hline') labels.push({ price: d.points[0].p, color })
      else if (d.id === this.selectedId)
        for (const pt of d.points) labels.push({ price: pt.p, color })
    }
    this.axisViews = labels.map((l) => {
      const y = series.priceToCoordinate(l.price) ?? -100
      const text = this.fmt(l.price)
      const light = l.color === '#ffffff' || l.color === '#eab308'
      return {
        coordinate: () => y,
        text: () => text,
        textColor: () => (light ? '#18181b' : '#ffffff'),
        backColor: () => l.color,
        tickVisible: () => false,
      }
    })
  }

  private paint(target: CanvasTarget) {
    const chart = this.chart
    if (!chart || !this.drawings.length) return
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const width = mediaSize.width
      for (const d of this.drawings) {
        const g = this.geometry(d)
        if (!g) continue
        const color = drawingColorHex(d.color, this.dark)
        const selected = d.id === this.selectedId
        ctx.save()
        ctx.lineWidth = selected ? 2 : 1.5
        ctx.strokeStyle = color
        if (g.kind === 'hline') {
          const y = Math.round(g.pts[0].y) + 0.5
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(width, y)
          ctx.stroke()
        } else if (g.kind === 'trend') {
          const [a, b] = g.pts
          const end = g.extendRight ? extendToRight(a, b, width) : b
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(end.x, end.y)
          ctx.stroke()
        } else {
          this.paintFib(ctx, d, g)
        }
        if (selected) this.paintHandles(ctx, g, color)
        ctx.restore()
      }
    })
  }

  private paintFib(
    ctx: CanvasRenderingContext2D,
    d: Drawing,
    g: DrawingGeometry
  ) {
    const [a, b] = g.pts
    const left = Math.min(a.x, b.x)
    const right = Math.max(a.x, b.x)
    const ys = g.levels ?? []
    // faint fill between neighbouring levels, in the lower level's colour
    for (let i = 0; i + 1 < ys.length; i++) {
      ctx.fillStyle = rgba(FIB_LEVELS[i + 1].color, 0.08)
      const top = Math.min(ys[i], ys[i + 1])
      ctx.fillRect(left, top, right - left, Math.abs(ys[i + 1] - ys[i]))
    }
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'right'
    ys.forEach((y, i) => {
      const { level, color } = FIB_LEVELS[i]
      const yy = Math.round(y) + 0.5
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(left, yy)
      ctx.lineTo(right, yy)
      ctx.stroke()
      const price = fibPrice(d.points[0].p, d.points[1].p, level)
      ctx.fillStyle = color
      ctx.fillText(`${level} (${this.fmt(price)})`, left - 4, yy)
    })
    // dashed diagonal from the first point to the second
    ctx.strokeStyle = drawingColorHex(d.color, this.dark)
    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.setLineDash([])
  }

  private paintHandles(
    ctx: CanvasRenderingContext2D,
    g: DrawingGeometry,
    color: string
  ) {
    if (g.kind === 'hline') return
    ctx.lineWidth = 1.5
    for (const p of g.pts) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2)
      ctx.fillStyle = this.dark ? '#18181b' : '#ffffff'
      ctx.fill()
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }
}
