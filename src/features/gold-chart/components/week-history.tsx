import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { type Weekday, type WeekSummary } from '../lib/weekdays'

const PAGE = 12
const DAY = 86400

const FILTERS = [
  'all',
  'up',
  'down',
  'monLow',
  'monHigh',
  'friHigh',
  'friLow',
] as const
type WeekFilter = (typeof FILTERS)[number]
const FILTER_LABEL: Record<WeekFilter, string> = {
  all: 'ทั้งหมด',
  up: 'สัปดาห์ขึ้น',
  down: 'สัปดาห์ลง',
  monLow: 'จันทร์ทำ Low',
  monHigh: 'จันทร์ทำ High',
  friHigh: 'ศุกร์ทำ High',
  friLow: 'ศุกร์ทำ Low',
}
// High/Low filters count complete weeks only, like the "เป็น High/Low สัปดาห์" columns
const keep: Record<WeekFilter, (w: WeekSummary) => boolean> = {
  all: () => true,
  up: (w) => w.dir > 0,
  down: (w) => w.dir < 0,
  monLow: (w) => w.complete && w.lowDay === 1,
  monHigh: (w) => w.complete && w.highDay === 1,
  friHigh: (w) => w.complete && w.highDay === 5,
  friLow: (w) => w.complete && w.lowDay === 5,
}

const SHORT: Record<Weekday, string> = {
  1: 'จ',
  2: 'อ',
  3: 'พ',
  4: 'พฤ',
  5: 'ศ',
}
const UP = '#16a34a'
const DOWN = '#dc2626'
const MON_LINE = '#6366f1'

const dateFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
})
const yearFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const n = (v: number) => Math.round(v).toLocaleString('en-US')

function Candle({
  cx,
  body,
  y,
  o,
  h,
  l,
  c,
}: {
  cx: number
  body: number
  y: (p: number) => number
  o: number
  h: number
  l: number
  c: number
}) {
  const color = c >= o ? UP : DOWN
  const top = y(Math.max(o, c))
  const bottom = y(Math.min(o, c))
  return (
    <g>
      <line
        x1={cx}
        x2={cx}
        y1={y(h)}
        y2={y(l)}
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
}

/** Five D1 slots (Mon–Fri, missing days left empty), a gap, then the W1 bar. */
function WeekCandles({ week }: { week: WeekSummary }) {
  const W = 240
  const H = 150
  const top = 14
  // Room for the L tag under the lowest wick, above the day labels
  const bottom = 28
  const slot = 32
  const w1x = slot * 5 + 24
  const span = week.high - week.low || 1
  const y = (p: number) => top + ((week.high - p) / span) * (H - top - bottom)
  const dayX = (wd: Weekday) => (wd - 1) * slot + slot / 2
  const mon = week.days[0].weekday === 1 ? week.days[0] : null
  const lastX = dayX(week.days[week.days.length - 1].weekday)

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className='h-36 w-full'
      role='img'
      aria-label='แท่ง D1 ของสัปดาห์และแท่ง W1 สรุป'
    >
      <rect
        x={w1x - 6}
        y={0}
        width={W - w1x + 6}
        height={H}
        className='fill-muted/60'
      />
      {mon &&
        [mon.high, mon.low].map((p, i) => (
          <line
            key={i}
            x1={dayX(1) - 8}
            x2={lastX + 8}
            y1={y(p)}
            y2={y(p)}
            stroke={MON_LINE}
            strokeDasharray='3 3'
            strokeWidth={1}
          />
        ))}
      {week.days.map((d) => {
        const cx = dayX(d.weekday)
        return (
          <g key={d.date}>
            <Candle
              cx={cx}
              body={slot * 0.55}
              y={y}
              o={d.open}
              h={d.high}
              l={d.low}
              c={d.close}
            />
            {d.weekday === week.highDay && (
              <text
                x={cx}
                y={y(d.high) - 3}
                textAnchor='middle'
                fontSize={9}
                fontWeight={700}
                fill={UP}
              >
                H
              </text>
            )}
            {d.weekday === week.lowDay && (
              <text
                x={cx}
                y={y(d.low) + 10}
                textAnchor='middle'
                fontSize={9}
                fontWeight={700}
                fill={DOWN}
              >
                L
              </text>
            )}
          </g>
        )
      })}
      {([1, 2, 3, 4, 5] as Weekday[]).map((wd) => (
        <text
          key={wd}
          x={dayX(wd)}
          y={H - 3}
          textAnchor='middle'
          fontSize={10}
          className='fill-muted-foreground'
        >
          {SHORT[wd]}
        </text>
      ))}
      <Candle
        cx={(w1x + W) / 2}
        body={22}
        y={y}
        o={week.open}
        h={week.high}
        l={week.low}
        c={week.close}
      />
      <text
        x={(w1x + W) / 2}
        y={H - 3}
        textAnchor='middle'
        fontSize={10}
        fontWeight={600}
        className='fill-muted-foreground'
      >
        W1
      </text>
    </svg>
  )
}

export function WeekHistory({
  weeks,
  onPick,
}: {
  /** Oldest first */
  weeks: WeekSummary[]
  /** Index of the week's first D1 bar */
  onPick: (index: number) => void
}) {
  const [filter, setFilter] = useState<WeekFilter>('all')
  const [page, setPage] = useState(0)
  const list = useMemo(
    () => weeks.filter(keep[filter]).reverse(),
    [weeks, filter]
  )
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const current = Math.min(page, pages - 1)
  const shown = list.slice(current * PAGE, current * PAGE + PAGE)
  const latest = weeks[weeks.length - 1]?.start

  return (
    <div className='flex flex-col gap-3 border-t pt-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h4 className='text-sm font-semibold'>
          ประวัติรายสัปดาห์{' '}
          <span className='font-normal text-muted-foreground'>
            ({n(list.length)} สัปดาห์)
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
        <p className='text-sm text-muted-foreground'>
          ไม่มีสัปดาห์ที่ตรงเงื่อนไข
        </p>
      ) : (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
          {shown.map((w) => {
            const fri = new Date((w.start + 4 * DAY) * 1000)
            const up = w.dir > 0
            const down = w.dir < 0
            return (
              <button
                key={w.start}
                type='button'
                onClick={() => onPick(w.days[0].index)}
                className='flex flex-col gap-1 rounded-lg border p-2 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                title='ดูสัปดาห์นี้บนกราฟ D1'
              >
                <div className='flex items-start justify-between gap-2'>
                  <div>
                    <div className='text-sm font-medium'>
                      {dateFmt.format(new Date(w.start * 1000))} –{' '}
                      {yearFmt.format(fri)}
                    </div>
                    <div className='text-xs text-muted-foreground tabular-nums'>
                      W1 {n(w.range)} จุด ·{' '}
                      <span
                        className={
                          up ? 'text-green-600' : down ? 'text-red-600' : ''
                        }
                      >
                        {w.changePct >= 0 ? '+' : ''}
                        {w.changePct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
                      up
                        ? 'bg-green-600/15 text-green-700 dark:text-green-400'
                        : down
                          ? 'bg-red-600/15 text-red-700 dark:text-red-400'
                          : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {up ? '▲ ขึ้น' : down ? '▼ ลง' : 'ทรงตัว'}
                  </span>
                </div>
                <WeekCandles week={w} />
                {!w.complete && (
                  <div className='text-xs text-amber-600'>
                    {w.start === latest
                      ? 'ยังไม่จบสัปดาห์'
                      : `มี ${w.days.length} วัน (วันหยุด)`}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}
      <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
        <span>
          H / L = วันที่ทำ High / Low ของสัปดาห์ · เส้นประม่วง = High/Low
          วันจันทร์ · แท่งขวาบนพื้นเทา = W1 สรุปจากจันทร์ถึงศุกร์ · ตัวกรอง
          High/Low นับเฉพาะสัปดาห์ที่ครบ 5 วัน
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
