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

type CanvasTarget = Parameters<IPrimitivePaneRenderer['draw']>[0]

/** One D1 bar's label: drawn just under its Low. */
export type DayLabel = {
  time: number
  low: number
  text: string
  muted: boolean
}

/** Labels hide when more bars than this are on screen (they would overlap). */
export const DAY_LABEL_MAX_BARS = 120

/**
 * Short weekday under each D1 bar (จ อ พ พฤ ศ, Sunday stubs "อา" in grey).
 * Only drawn while zoomed in to at most DAY_LABEL_MAX_BARS bars.
 */
export class DayLabelPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApiBase<Time> | null = null
  private series: ISeriesApi<SeriesType, Time> | null = null
  private requestUpdate: (() => void) | null = null
  private labels: DayLabel[] = []
  private visible = false
  private textColor = '#52525b'

  private readonly view: IPrimitivePaneView = {
    zOrder: () => 'top',
    renderer: () => (this.visible && this.labels.length ? this.renderer : null),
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

  setData(labels: DayLabel[], visible: boolean, textColor: string) {
    this.labels = labels
    this.visible = visible
    this.textColor = textColor
    this.requestUpdate?.()
  }

  paneViews() {
    return [this.view]
  }

  private paint(target: CanvasTarget) {
    const chart = this.chart
    const series = this.series
    if (!chart || !series) return
    const range = chart.timeScale().getVisibleLogicalRange()
    if (!range || range.to - range.from > DAY_LABEL_MAX_BARS) return
    const from = Math.max(0, Math.floor(range.from))
    const to = Math.min(this.labels.length - 1, Math.ceil(range.to))
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      for (let i = from; i <= to; i++) {
        const l = this.labels[i]
        const x = chart.timeScale().logicalToCoordinate(i as never)
        const y = series.priceToCoordinate(l.low)
        if (x === null || y === null) continue
        ctx.fillStyle = l.muted ? 'rgba(161,161,170,0.8)' : this.textColor
        ctx.fillText(l.text, x, y + 4)
      }
    })
  }
}
