import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { type Candle } from '../lib/candles'
import {
  dayHistory,
  H4_SLOTS,
  slotStats,
  thaiOffsetHours,
} from '../lib/day-slots'
import { type Group } from '../lib/groups'
import { rangeBounds } from '../lib/runs'
import { pct } from '../lib/weekdays'
import { GroupHistory, type GroupFilter } from './group-history'

const RANGES = ['all', '10y', '5y', '1y'] as const
type Range = (typeof RANGES)[number]
const RANGE_LABEL: Record<Range, string> = {
  all: 'ทั้งหมด',
  '10y': '10 ปี',
  '5y': '5 ปี',
  '1y': '1 ปี',
}
const STORAGE_KEY = 'gold-chart.h4-day'

function loadRange(): Range {
  const saved = localStorage.getItem(STORAGE_KEY)
  return RANGES.includes(saved as Range) ? (saved as Range) : 'all'
}

const LAST = H4_SLOTS - 1
// High/Low filters count complete days only, like the "เป็น High/Low วัน" columns
const DAY_FILTERS: GroupFilter[] = [
  { id: 'all', label: 'ทั้งหมด', keep: () => true },
  { id: 'up', label: 'วันขึ้น', keep: (g) => g.dir > 0 },
  { id: 'down', label: 'วันลง', keep: (g) => g.dir < 0 },
  {
    id: 'firstLow',
    label: 'แท่งแรกทำ Low',
    keep: (g) => g.complete && g.lowSlot === 0,
  },
  {
    id: 'firstHigh',
    label: 'แท่งแรกทำ High',
    keep: (g) => g.complete && g.highSlot === 0,
  },
  {
    id: 'lastHigh',
    label: 'แท่งสุดท้ายทำ High',
    keep: (g) => g.complete && g.highSlot === LAST,
  },
  {
    id: 'lastLow',
    label: 'แท่งสุดท้ายทำ Low',
    keep: (g) => g.complete && g.lowSlot === LAST,
  },
]

const dayFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const n = (v: number) => Math.round(v).toLocaleString('en-US')
const p = (v: number | null, digits = 1) =>
  v === null ? '–' : `${v.toFixed(digits)}%`
const hh = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`

function cellTone(v: number | null, max: number | null) {
  return v !== null && max !== null && v === max
    ? 'bg-amber-500/15 font-semibold'
    : ''
}

function HeadTip({ label, tip }: { label: string; tip: string }) {
  return (
    <Tooltip>
      <TooltipTrigger className='cursor-help underline decoration-dotted underline-offset-4'>
        {label}
      </TooltipTrigger>
      <TooltipContent className='max-w-72'>{tip}</TooltipContent>
    </Tooltip>
  )
}

export function H4DayCard({
  candles,
  point,
  loading,
  onPick,
}: {
  /** H4 bars, oldest first */
  candles: Candle[]
  point: number
  loading: boolean
  /** Index of the clicked day's first H4 bar in candles */
  onPick: (index: number) => void
}) {
  const [range, setRange] = useState<Range>(loadRange)
  const data = useMemo(() => {
    if (!candles.length) return null
    const [from] = rangeBounds(range, candles[candles.length - 1].server)
    return {
      ...slotStats(candles, point, from),
      history: dayHistory(candles, point, from),
    }
  }, [candles, point, range])
  // Thai time of each slot, from the broker's current offset (changes with DST)
  const thai = candles.length ? thaiOffsetHours(candles[candles.length - 1]) : 5
  const slotLabel = (s: number) => `${hh(s * 4)} (${hh(s * 4 + thai)} ไทย)`

  const maxOf = (f: (i: number) => number | null) => {
    if (!data) return null
    const vals = data.rows
      .map((_, i) => f(i))
      .filter((v): v is number => v !== null)
    return vals.length ? Math.max(...vals) : null
  }
  const cols = data && {
    green: maxOf((i) => pct(data.rows[i].green)),
    red: maxOf((i) => pct(data.rows[i].red)),
    range: maxOf((i) => data.rows[i].avgRangePct),
    high: maxOf((i) => pct(data.rows[i].dayHigh)),
    low: maxOf((i) => pct(data.rows[i].dayLow)),
  }

  return (
    <Card>
      <CardContent className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <h3 className='font-semibold'>แท่ง H4 ในวัน · D1</h3>
            <p className='text-sm text-muted-foreground'>
              วัน = 00:00–24:00 ตามเวลาโบรกเกอร์ แบ่งเป็น H4 6 ช่วง ·
              นับเฉพาะจันทร์ถึงศุกร์ (แท่งคืนวันอาทิตย์ไม่นับ) · ทิศของวัน =
              Close แท่งสุดท้าย เทียบกับ Open แท่งแรก
              {data && ` · ${n(data.days)} วัน`}
            </p>
          </div>
          <div className='flex flex-wrap gap-2'>
            {RANGES.map((r) => (
              <Button
                key={r}
                type='button'
                size='sm'
                variant={range === r ? 'default' : 'outline'}
                aria-pressed={range === r}
                className='h-8 px-3'
                onClick={() => {
                  setRange(r)
                  localStorage.setItem(STORAGE_KEY, r)
                }}
              >
                {RANGE_LABEL[r]}
              </Button>
            ))}
          </div>
        </div>

        {loading || !data ? (
          <Skeleton className='h-64 w-full' />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <HeadTip
                      label='ช่วง H4'
                      tip='เวลาเปิดแท่งตามโบรกเกอร์ (ในวงเล็บคือเวลาไทยตอนนี้ ซึ่งเลื่อน 1 ชั่วโมงตามเวลาออมแสงของโบรกเกอร์)'
                    />
                  </TableHead>
                  <TableHead className='text-right'>จำนวน</TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='แท่งเขียว'
                      tip='ปิดสูงกว่าเปิด (Close > Open) · % ของช่วงนั้นทั้งหมด'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='แท่งแดง'
                      tip='ปิดต่ำกว่าเปิด (Close < Open) · ปิดเท่ากับเปิดพอดีไม่นับทั้งสองฝั่ง'
                    />
                  </TableHead>
                  <TableHead className='text-right'>Range เฉลี่ย</TableHead>
                  <TableHead className='text-right'>Range % ราคา</TableHead>
                  <TableHead className='text-right'>เปลี่ยนเฉลี่ย</TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='เป็น High วัน'
                      tip='นับเฉพาะวันที่ครบ 6 แท่ง · ถ้าเท่ากันให้แท่งก่อน'
                    />
                  </TableHead>
                  <TableHead className='text-right'>เป็น Low วัน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((r) => (
                  <TableRow key={r.slot} className='tabular-nums'>
                    <TableCell className='font-medium'>
                      {slotLabel(r.slot)}
                    </TableCell>
                    <TableCell className='text-right'>{n(r.count)}</TableCell>
                    <TableCell
                      className={`text-right ${cellTone(pct(r.green), cols!.green)}`}
                    >
                      {p(pct(r.green))}
                    </TableCell>
                    <TableCell
                      className={`text-right ${cellTone(pct(r.red), cols!.red)}`}
                    >
                      {p(pct(r.red))}
                    </TableCell>
                    <TableCell className='text-right'>
                      {r.avgRange === null ? '–' : `${n(r.avgRange)} จุด`}
                    </TableCell>
                    <TableCell
                      className={`text-right ${cellTone(r.avgRangePct, cols!.range)}`}
                    >
                      {p(r.avgRangePct, 2)}
                    </TableCell>
                    <TableCell
                      className={
                        r.avgChangePct === null
                          ? 'text-right'
                          : r.avgChangePct >= 0
                            ? 'text-right text-green-600'
                            : 'text-right text-red-600'
                      }
                    >
                      {r.avgChangePct === null
                        ? '–'
                        : `${r.avgChangePct >= 0 ? '+' : ''}${r.avgChangePct.toFixed(3)}%`}
                    </TableCell>
                    <TableCell
                      className={`text-right ${cellTone(pct(r.dayHigh), cols!.high)}`}
                    >
                      {p(pct(r.dayHigh))}
                    </TableCell>
                    <TableCell
                      className={`text-right ${cellTone(pct(r.dayLow), cols!.low)}`}
                    >
                      {p(pct(r.dayLow))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className='-mt-2 text-xs text-muted-foreground'>
              พื้นเหลือง = ค่าสูงสุดของคอลัมน์ · ถ้าราคาเดินแบบสุ่ม
              แท่งแรกและแท่งสุดท้ายของวันมีโอกาสเป็น High/Low
              มากกว่าแท่งกลางวันอยู่แล้ว ให้ดูว่าเกินหรือต่ำกว่าที่ควร
            </p>

            <GroupHistory
              title='ประวัติรายวัน'
              unit='วัน'
              groups={data.history}
              filters={DAY_FILTERS}
              slotLabels={Array.from({ length: H4_SLOTS }, (_, s) =>
                hh(s * 4 + thai).slice(0, 2)
              )}
              summaryLabel='D1'
              dateLabel={(g: Group) => dayFmt.format(new Date(g.start * 1000))}
              incompleteLabel={(g, latest) =>
                latest ? 'ยังไม่จบวัน' : `มี ${g.bars.length} แท่ง H4`
              }
              legend='ตัวเลขใต้แท่ง = ชั่วโมงเปิดแท่งเวลาไทย · H / L = แท่งที่ทำ High / Low ของวัน · เส้นประม่วง = High/Low แท่ง H4 แรก · แท่งขวาบนพื้นเทา = D1 สรุปจาก H4 ทั้งวัน · ตัวกรอง High/Low นับเฉพาะวันที่ครบ 6 แท่ง'
              onPick={(g) => onPick(g.bars[0].index)}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
