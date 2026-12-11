import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { type Candle } from '../lib/candles'
import { type PhaseBar } from '../lib/phases'
import { type RunBar } from '../lib/runs'
import { PhaseChip } from './phase-chip'

/** Bars drawn before the run bar */
const HISTORY_BEFORE = 5
/** Bars drawn after it, at least (more when the window is longer) */
const HISTORY_AFTER_MIN = 5
const PAGE = 12

const FILTERS = ['all', 'reversed', 'held', 'up', 'down'] as const
type HistoryFilter = (typeof FILTERS)[number]
const FILTER_LABEL: Record<HistoryFilter, string> = {
  all: 'ทั้งหมด',
  reversed: 'กลับตัว',
  held: 'ไม่กลับ',
  up: 'แท่งเขียว',
  down: 'แท่งแดง',
}

const UP = '#16a34a'
const DOWN = '#dc2626'

const dateFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  hour: '2-digit',
  minute: '2-digit',
})
const n = (v: number) => Math.round(v).toLocaleString('en-US')

/** Broker date of a D1 bar (Candle.server is broker time read as UTC). */
function barDate(c: Candle) {
  const d = new Date(c.server * 1000)
  return { date: dateFmt.format(d), time: timeFmt.format(d) }
}

function MiniCandles({
  candles,
  bar,
  lookahead,
  point,
}: {
  candles: Candle[]
  bar: RunBar
  lookahead: number
  point: number
}) {
  const from = Math.max(0, bar.index - HISTORY_BEFORE)
  const to = Math.min(
    candles.length - 1,
    bar.index + Math.max(HISTORY_AFTER_MIN, lookahead)
  )
  const run = candles[bar.index]
  const extreme = bar.up ? run.high : run.low
  const target = bar.up
    ? run.high - bar.needed * point
    : run.low + bar.needed * point
  let hi = target
  let lo = target
  for (let i = from; i <= to; i++) {
    hi = Math.max(hi, candles[i].high)
    lo = Math.min(lo, candles[i].low)
  }
  const W = 240
  const H = 120
  const pad = 6
  const slot = W / (to - from + 1)
  const body = Math.max(2, slot * 0.6)
  const y = (p: number) => pad + ((hi - p) / (hi - lo || 1)) * (H - pad * 2)
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className='h-28 w-full'
      role='img'
      aria-label='แท่งเทียนรอบแท่งที่วิ่ง'
    >
      <rect
        x={(bar.index - from) * slot}
        y={0}
        width={slot}
        height={H}
        className='fill-amber-400/15'
      />
      <line
        x1={0}
        x2={W}
        y1={y(extreme)}
        y2={y(extreme)}
        stroke='#94a3b8'
        strokeDasharray='3 3'
        strokeWidth={1}
      />
      <line
        x1={0}
        x2={W}
        y1={y(target)}
        y2={y(target)}
        stroke={bar.reversed ? UP : '#f59e0b'}
        strokeDasharray='4 3'
        strokeWidth={1}
      />
      {Array.from({ length: to - from + 1 }, (_, k) => {
        const i = from + k
        const c = candles[i]
        const cx = k * slot + slot / 2
        const color = c.close >= c.open ? UP : DOWN
        // Bars after the counted window are faded
        const faded = i > bar.index + lookahead
        const top = y(Math.max(c.open, c.close))
        const bottom = y(Math.min(c.open, c.close))
        return (
          <g key={i} opacity={faded ? 0.3 : 1}>
            <line
              x1={cx}
              x2={cx}
              y1={y(c.high)}
              y2={y(c.low)}
              stroke={color}
              strokeWidth={1}
            />
            <rect
              x={cx - body / 2}
              y={top}
              width={body}
              height={Math.max(1, bottom - top)}
              fill={color}
            />
          </g>
        )
      })}
    </svg>
  )
}

export function RunHistory({
  title,
  candles,
  bars,
  lookahead,
  point,
  onPick,
  phaseOf,
}: {
  title: string
  /** D1 bars, oldest first */
  candles: Candle[]
  /** The rule's bars, oldest first */
  bars: RunBar[]
  lookahead: number
  point: number
  /** Index of the clicked run bar in candles */
  onPick: (index: number) => void
  /** Phase the run bar is counted under */
  phaseOf?: (index: number) => PhaseBar | null
}) {
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [page, setPage] = useState(0)
  const list = useMemo(() => {
    const keep = (b: RunBar) =>
      filter === 'reversed'
        ? b.reversed
        : filter === 'held'
          ? !b.reversed
          : filter === 'up'
            ? b.up
            : filter === 'down'
              ? !b.up
              : true
    return bars.filter(keep).reverse()
  }, [bars, filter])
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const current = Math.min(page, pages - 1)
  const shown = list.slice(current * PAGE, current * PAGE + PAGE)

  return (
    <div className='flex flex-col gap-3 border-t pt-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h4 className='text-sm font-semibold'>
          ประวัติ: {title}{' '}
          <span className='font-normal text-muted-foreground'>
            ({n(list.length)} ครั้ง)
          </span>
        </h4>
        <div className='flex flex-wrap gap-2'>
          {FILTERS.map((f) => (
            <Button
              key={f}
              type='button'
              size='sm'
              variant={filter === f ? 'default' : 'outline'}
              aria-pressed={filter === f}
              className='h-7 px-2.5 text-xs'
              onClick={() => {
                setFilter(f)
                setPage(0)
              }}
            >
              {FILTER_LABEL[f]}
            </Button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className='text-sm text-muted-foreground'>ไม่มีแท่งที่ตรงเงื่อนไข</p>
      ) : (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
          {shown.map((b) => {
            const c = candles[b.index]
            const { date, time } = barDate(c)
            return (
              <button
                key={b.index}
                type='button'
                onClick={() => onPick(b.index)}
                className='flex flex-col gap-1 rounded-lg border p-2 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                title='ดูแท่งนี้บนกราฟ D1'
              >
                <div className='flex items-start justify-between gap-2'>
                  <div>
                    <div className='text-sm font-medium'>{date}</div>
                    <div className='text-xs text-muted-foreground'>
                      เปิดแท่ง {time} (เวลาโบรกเกอร์) ·{' '}
                      <span
                        className={b.up ? 'text-green-600' : 'text-red-600'}
                      >
                        {b.up ? 'เขียว' : 'แดง'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
                      b.reversed
                        ? 'bg-green-600/15 text-green-700 dark:text-green-400'
                        : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {b.reversed ? '✓ กลับตัว' : b.pending ? 'รอ' : '✗ ไม่กลับ'}
                  </span>
                </div>
                {phaseOf && (
                  <PhaseChip
                    phase={phaseOf(b.index)}
                    prefix='เฟส '
                    className='self-start'
                  />
                )}
                <MiniCandles
                  candles={candles}
                  bar={b}
                  lookahead={lookahead}
                  point={point}
                />
                <div className='flex justify-between text-xs tabular-nums'>
                  <span>วิ่ง {n(b.run)}</span>
                  <span>
                    กลับ {n(b.reversal)}{' '}
                    <span className='text-muted-foreground'>
                      / ต้อง {n(b.needed)}
                    </span>
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
      <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
        <span>
          พื้นเหลือง = แท่งที่วิ่ง · เส้นประเทา = ปลายแท่ง · เส้นประสี =
          ระดับที่ต้องกลับถึง · แท่งจาง = เลยช่วงที่นับ
        </span>
        {pages > 1 && (
          <div className='flex items-center gap-1'>
            <Button
              variant='outline'
              size='icon'
              className='size-7'
              aria-label='หน้าก่อน'
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft className='size-4' />
            </Button>
            <span className='tabular-nums'>
              {current + 1} / {pages}
            </span>
            <Button
              variant='outline'
              size='icon'
              className='size-7'
              aria-label='หน้าถัดไป'
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight className='size-4' />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
