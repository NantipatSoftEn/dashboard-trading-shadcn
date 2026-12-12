import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CandlestickSeries,
  ColorType,
  createChart,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useTheme } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { type Candle, chartTimeLabel, PATTERN_INFO } from '../lib/candles'
import {
  CHAIN_BASE,
  DAY_CANDLE_MODE_LABEL,
  DAY_CANDLE_MODES,
  type DayCandleMode,
  dayCandles,
  summarizeDayCandles,
} from '../lib/day-candles'
import { type PhaseBar } from '../lib/phases'
import {
  type StatsScope,
  WEEKDAY_LABEL,
  type Weekday,
  WEEKDAYS,
} from '../lib/weekdays'
import { PhaseChip } from './phase-chip'

const UP = '#16a34a'
const DOWN = '#dc2626'
const INITIAL_BARS = 150
const STORAGE_KEY = 'gold-stats.day-candles'

type Settings = { weekday: Weekday; mode: DayCandleMode }

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return {
      weekday: WEEKDAYS.includes(s.weekday) ? s.weekday : 1,
      mode: DAY_CANDLE_MODES.includes(s.mode) ? s.mode : 'chain',
    }
  } catch {
    return { weekday: 1, mode: 'chain' }
  }
}

const MODE_TIP: Record<DayCandleMode, string> = {
  chain: `แต่ละแท่งเปิดที่ราคาปิดของแท่งก่อนหน้า (เริ่มที่ ${CHAIN_BASE}) ขนาดตัวแท่งและไส้เป็น % ตามจริง · เหมือนดูเฉพาะวันนี้ต่อกัน ตัวเลขบนแกนเป็นค่าสมมติ`,
  real: 'ราคาจริงของแต่ละวัน แท่งจะมีช่องว่างเพราะวันอื่นในสัปดาห์ขยับราคาไปแล้ว',
  zero: 'ทุกแท่งเริ่มที่ 0 แกนเป็น % จากราคาเปิดของแท่งนั้น เทียบขนาดและรูปร่างแท่งได้ง่าย',
}

const num = (v: number, d = 0) =>
  v.toLocaleString('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  })
const pctText = (v: number | null, d = 1) =>
  v === null ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(d)}%`

function Stat({
  label,
  tip,
  children,
}: {
  label: string
  tip: string
  children: React.ReactNode
}) {
  return (
    <div className='flex flex-col'>
      <Tooltip>
        <TooltipTrigger className='cursor-help text-left text-xs text-muted-foreground underline decoration-dotted underline-offset-4'>
          {label}
        </TooltipTrigger>
        <TooltipContent className='max-w-72'>{tip}</TooltipContent>
      </Tooltip>
      <span className='font-semibold tabular-nums'>{children}</span>
    </div>
  )
}

export function DayCandlesCard({
  candles,
  point,
  digits,
  loading,
  onPick,
  scope,
  phaseOf,
}: {
  /** D1 bars, oldest first */
  candles: Candle[]
  point: number
  digits: number
  loading: boolean
  /** Index of the clicked bar in candles */
  onPick: (index: number) => void
  /** Time range and phase filter of the page */
  scope: StatsScope
  /** D1 phase each bar is counted under */
  phaseOf?: (index: number) => PhaseBar | null
}) {
  const [settings, setSettingsState] = useState(loadSettings)
  const setSettings = (next: Partial<Settings>) =>
    setSettingsState((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  const { weekday, mode } = settings

  const bars = useMemo(
    () => dayCandles(candles, weekday, mode, point, scope),
    [candles, weekday, mode, point, scope]
  )
  const summary = useMemo(() => summarizeDayCandles(bars), [bars])
  const [hover, setHover] = useState<number | null>(null)
  const shown = bars[hover ?? bars.length - 1]

  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const boxRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const live = useRef({ bars, onPick })
  useEffect(() => {
    live.current = { bars, onPick }
  })

  // The chart lives while the card is mounted and has data
  const ready = !loading && candles.length > 0
  useEffect(() => {
    if (!ready || !boxRef.current) return
    const chart = createChart(boxRef.current, {
      autoSize: true,
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, rightOffset: 3 },
      localization: {
        timeFormatter: (t: Time) => chartTimeLabel(t as number, 'D1'),
      },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      borderUpColor: UP,
      borderDownColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
    })
    chart.subscribeCrosshairMove((p) => {
      const i = p.logical === undefined ? null : Math.round(p.logical)
      setHover(i !== null && i >= 0 && i < live.current.bars.length ? i : null)
    })
    chart.subscribeClick((p) => {
      if (p.logical === undefined || p.logical === null) return
      const b = live.current.bars[Math.round(p.logical)]
      if (b) live.current.onPick(b.index)
    })
    chartRef.current = chart
    seriesRef.current = series
    return () => {
      chart.remove()
      chartRef.current = null
      seriesRef.current = null
    }
  }, [ready])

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
  }, [dark, ready])

  // Data; zoom to the latest bars when the weekday changes
  const zoomKey = useRef<string | null>(null)
  useEffect(() => {
    const series = seriesRef.current
    const chart = chartRef.current
    if (!series || !chart) return
    series.applyOptions({
      priceFormat:
        mode === 'real'
          ? { type: 'price', precision: digits, minMove: point }
          : { type: 'price', precision: 2, minMove: 0.01 },
    })
    series.setData(
      bars.map((b) => ({ time: b.date as UTCTimestamp, ...b.draw }))
    )
    const key = `${weekday}|${bars.length}`
    if (zoomKey.current !== key && bars.length) {
      zoomKey.current = key
      chart.timeScale().setVisibleLogicalRange({
        from: bars.length - INITIAL_BARS,
        to: bars.length + 3,
      })
    }
  }, [bars, mode, weekday, digits, point, ready])

  const phase = shown ? (phaseOf?.(shown.index) ?? null) : null

  return (
    <Card>
      <CardContent className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <h3 className='font-semibold'>แท่งตามวัน · D1</h3>
            <p className='text-sm text-muted-foreground'>
              แท่ง D1 ของวันที่เลือกทุกแท่งเรียงต่อกันตามเวลา
              (แท่งวันอาทิตย์รวมเข้ากับวันจันทร์) · ชี้แท่งดูราคาจริง ·
              คลิกเพื่อเปิดวันนั้นบนกราฟทองคำ
            </p>
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
          <div className='flex gap-1'>
            {WEEKDAYS.map((w) => (
              <Button
                key={w}
                type='button'
                size='sm'
                variant={weekday === w ? 'default' : 'outline'}
                aria-pressed={weekday === w}
                onClick={() => setSettings({ weekday: w })}
                className='h-8 px-3'
              >
                {WEEKDAY_LABEL[w]}
              </Button>
            ))}
          </div>
          <div className='flex gap-1'>
            {DAY_CANDLE_MODES.map((m) => (
              <Tooltip key={m}>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    size='sm'
                    variant={mode === m ? 'secondary' : 'ghost'}
                    aria-pressed={mode === m}
                    onClick={() => setSettings({ mode: m })}
                    className='h-8 px-3'
                  >
                    {DAY_CANDLE_MODE_LABEL[m]}
                  </Button>
                </TooltipTrigger>
                <TooltipContent className='max-w-72'>
                  {MODE_TIP[m]}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>

        {!ready ? (
          <Skeleton className='h-[480px] w-full' />
        ) : (
          <>
            <div className='flex flex-wrap gap-x-6 gap-y-2 rounded-lg border p-3 text-sm'>
              <Stat
                label='จำนวนแท่ง'
                tip='แท่งของวันนี้ในช่วงเวลาและเฟสที่เลือก'
              >
                {num(summary.count)}
              </Stat>
              <Stat
                label='เขียว / แดง'
                tip='Close > Open = เขียว, Close < Open = แดง (เท่ากันไม่นับ)'
              >
                <span className='text-green-600'>
                  {summary.count
                    ? `${((summary.green / summary.count) * 100).toFixed(0)}%`
                    : '–'}
                </span>
                {' / '}
                <span className='text-red-600'>
                  {summary.count
                    ? `${((summary.red / summary.count) * 100).toFixed(0)}%`
                    : '–'}
                </span>
              </Stat>
              <Stat
                label='Range เฉลี่ย'
                tip='(High − Low) ÷ Open เฉลี่ย และเป็นจุด'
              >
                {summary.avgRangePct === null
                  ? '–'
                  : `${summary.avgRangePct.toFixed(2)}% · ${num(summary.avgRangePts ?? 0)} จุด`}
              </Stat>
              {summary.patterns.map((p) => (
                <Stat
                  key={p.label}
                  label={p.label}
                  tip={`% ของแท่งที่เป็น ${p.label} (เทียบกับวันซื้อขายก่อนหน้าจริง แบบเดียวกับตารางหน้ากราฟ)`}
                >
                  {p.pct === null ? '–' : `${p.pct.toFixed(0)}%`}
                </Stat>
              ))}
              <Stat
                label='ผลสะสม'
                tip={`ถ้าต่อแท่งวัน${WEEKDAY_LABEL[weekday]}ทั้งหมดกัน (Close ÷ Open คูณกันทุกแท่ง) ได้เท่าไร`}
              >
                <span
                  className={
                    (summary.cumulativePct ?? 0) >= 0
                      ? 'text-green-600'
                      : 'text-red-600'
                  }
                >
                  {pctText(summary.cumulativePct)}
                </span>
              </Stat>
            </div>

            <div className='relative'>
              <div ref={boxRef} className='h-[480px] w-full' />
              {shown && (
                <div className='pointer-events-none absolute top-2 left-2 z-10 rounded-md border bg-background/90 px-3 py-2 text-xs shadow-sm backdrop-blur'>
                  <div className='font-medium'>
                    {chartTimeLabel(shown.date, 'D1')}
                    {hover === null && (
                      <span className='text-muted-foreground'> · ล่าสุด</span>
                    )}
                  </div>
                  <div className='tabular-nums'>
                    O {num(shown.open, digits)} H {num(shown.high, digits)} L{' '}
                    {num(shown.low, digits)} C {num(shown.close, digits)}
                  </div>
                  <div className='tabular-nums'>
                    <span
                      className={
                        shown.changePct >= 0 ? 'text-green-600' : 'text-red-600'
                      }
                    >
                      {pctText(shown.changePct, 2)}
                    </span>{' '}
                    · range {num(shown.rangePts)} จุด
                  </div>
                  {(phase || shown.patterns.length > 0) && (
                    <div className='mt-1 flex flex-wrap items-center gap-1'>
                      <PhaseChip phase={phase} />
                      {shown.patterns.map((p) => (
                        <span
                          key={p}
                          className='rounded bg-muted px-1.5 py-0.5'
                        >
                          {PATTERN_INFO[p].short}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {bars.length === 0 && (
                <div className='absolute inset-0 flex items-center justify-center text-sm text-muted-foreground'>
                  ไม่มีแท่งในช่วงหรือเฟสที่เลือก
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
