import { useMemo } from 'react'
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
import { type Group } from '../lib/groups'
import { type PhaseBar } from '../lib/phases'
import {
  BIG_GAP_POINTS,
  NEAR_EXTREME,
  pct,
  type Ratio,
  type StatsScope,
  WEEKDAY_LABEL,
  weekdayStats,
  weekHistory,
} from '../lib/weekdays'
import { GroupHistory, type GroupFilter } from './group-history'
import { HeadTip } from './head-tip'

const DAY = 86400
// High/Low filters count complete weeks only, like the "เป็น High/Low สัปดาห์" columns
const WEEK_FILTERS: GroupFilter[] = [
  { id: 'all', label: 'ทั้งหมด', keep: () => true },
  { id: 'up', label: 'สัปดาห์ขึ้น', keep: (g) => g.dir > 0 },
  { id: 'down', label: 'สัปดาห์ลง', keep: (g) => g.dir < 0 },
  {
    id: 'monLow',
    label: 'จันทร์ทำ Low',
    keep: (g) => g.complete && g.lowSlot === 0,
  },
  {
    id: 'monHigh',
    label: 'จันทร์ทำ High',
    keep: (g) => g.complete && g.highSlot === 0,
  },
  {
    id: 'friHigh',
    label: 'ศุกร์ทำ High',
    keep: (g) => g.complete && g.highSlot === 4,
  },
  {
    id: 'friLow',
    label: 'ศุกร์ทำ Low',
    keep: (g) => g.complete && g.lowSlot === 4,
  },
]
const shortFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
})
const longFmt = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const weekLabel = (g: Group) =>
  `${shortFmt.format(new Date(g.start * 1000))} – ${longFmt.format(new Date((g.start + 4 * DAY) * 1000))}`

const n = (v: number) => Math.round(v).toLocaleString('en-US')
const p = (v: number | null, digits = 1) =>
  v === null ? '–' : `${v.toFixed(digits)}%`

function RatioTile({
  label,
  tip,
  r,
}: {
  label: string
  tip: string
  r: Ratio
}) {
  return (
    <div className='rounded-lg border p-3'>
      <Tooltip>
        <TooltipTrigger className='cursor-help text-left text-xs text-muted-foreground underline decoration-dotted underline-offset-4'>
          {label}
        </TooltipTrigger>
        <TooltipContent className='max-w-72'>{tip}</TooltipContent>
      </Tooltip>
      <div className='mt-1 text-lg font-semibold tabular-nums'>{p(pct(r))}</div>
      <div className='text-xs text-muted-foreground tabular-nums'>
        {n(r.hit)} จาก {n(r.of)} สัปดาห์
      </div>
    </div>
  )
}

function ValueTile({
  label,
  tip,
  value,
  sub,
}: {
  label: string
  tip: string
  value: string
  sub: string
}) {
  return (
    <div className='rounded-lg border p-3'>
      <Tooltip>
        <TooltipTrigger className='cursor-help text-left text-xs text-muted-foreground underline decoration-dotted underline-offset-4'>
          {label}
        </TooltipTrigger>
        <TooltipContent className='max-w-72'>{tip}</TooltipContent>
      </Tooltip>
      <div className='mt-1 text-lg font-semibold tabular-nums'>{value}</div>
      <div className='text-xs text-muted-foreground tabular-nums'>{sub}</div>
    </div>
  )
}

/** Highest value in a column gets a tint, so the stand-out day is easy to spot */
function cellTone(v: number | null, max: number | null) {
  return v !== null && max !== null && v === max
    ? 'bg-amber-500/15 font-semibold'
    : ''
}

export function WeekdayCard({
  candles,
  point,
  loading,
  onPick,
  scope,
  phaseOf,
  phaseFiltered,
}: {
  /** D1 bars, oldest first */
  candles: Candle[]
  point: number
  loading: boolean
  /** Index of the clicked week's first D1 bar in candles */
  onPick: (index: number) => void
  /** Time range and phase filter of the page */
  scope: StatsScope
  /** D1 phase each bar is counted under */
  phaseOf?: (index: number) => PhaseBar | null
  /** A phase filter is on */
  phaseFiltered?: boolean
}) {
  const stats = useMemo(() => {
    if (!candles.length) return null
    return {
      ...weekdayStats(candles, point, scope),
      history: weekHistory(candles, point, scope),
    }
  }, [candles, point, scope])

  const maxOf = (f: (i: number) => number | null) => {
    if (!stats) return null
    const vals = stats.rows
      .map((_, i) => f(i))
      .filter((v): v is number => v !== null)
    return vals.length ? Math.max(...vals) : null
  }
  const cols = stats && {
    green: maxOf((i) => pct(stats.rows[i].green)),
    red: maxOf((i) => pct(stats.rows[i].red)),
    range: maxOf((i) => stats.rows[i].avgRangePct),
    high: maxOf((i) => pct(stats.rows[i].weekHigh)),
    low: maxOf((i) => pct(stats.rows[i].weekLow)),
  }

  return (
    <Card>
      <CardContent className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <h3 className='font-semibold'>พฤติกรรมวันในสัปดาห์ · D1</h3>
            <p className='text-sm text-muted-foreground'>
              สัปดาห์ = จันทร์ถึงศุกร์ตามวันที่ของโบรกเกอร์
              (แท่งวันอาทิตย์รวมเข้ากับวันจันทร์) · ทิศของสัปดาห์ = Close
              วันสุดท้าย เทียบกับ Open วันจันทร์
              {stats && ` · ${n(stats.weeks)} สัปดาห์`}
            </p>
          </div>
        </div>

        {loading || !stats ? (
          <Skeleton className='h-64 w-full' />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <HeadTip
                      label='วัน'
                      tip='วันตามวันที่ของโบรกเกอร์ · แท่งวันอาทิตย์ (ตลาดเปิดคืนวันอาทิตย์) รวมเข้ากับวันจันทร์ ส่วนวันเสาร์ไม่นับ'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='จำนวน'
                      tip='จำนวนแท่ง D1 ของวันนั้นในช่วงเวลาที่เลือก · ถ้าเลือกเฟส นับเฉพาะวันที่อยู่ในเฟสนั้น · จำนวนน้อยแปลว่า % ข้างๆ เชื่อได้น้อย'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='แท่งเขียว'
                      tip='ปิดสูงกว่าเปิด (Close > Open) · % ของวันนั้นทั้งหมด'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='แท่งแดง'
                      tip='ปิดต่ำกว่าเปิด (Close < Open) · วันที่ปิดเท่ากับเปิดพอดีไม่นับทั้งสองฝั่ง'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='Range เฉลี่ย'
                      tip='High − Low ของแท่งเฉลี่ย เป็นจุด (point ของโบรกเกอร์) · บอกว่าวันนั้นปกติวิ่งกว้างแค่ไหน'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='Range % ราคา'
                      tip='(High − Low) ÷ Open × 100 เฉลี่ย · ใช้เทียบข้ามปีได้ดีกว่าจุด เพราะราคาทองแต่ละช่วงต่างกันมาก'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='เปลี่ยนเฉลี่ย'
                      tip='(Close − Open) ÷ Open × 100 เฉลี่ย คิดเครื่องหมาย · บวก = โดยเฉลี่ยวันนั้นปิดสูงกว่าเปิด'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='เป็น High สัปดาห์'
                      tip='% ที่วันนั้นทำ High สูงสุดของสัปดาห์ · นับเฉพาะสัปดาห์ที่ครบ 5 วัน · ถ้าเท่ากันให้วันแรก'
                    />
                  </TableHead>
                  <TableHead className='text-right'>
                    <HeadTip
                      label='เป็น Low สัปดาห์'
                      tip='% ที่วันนั้นทำ Low ต่ำสุดของสัปดาห์ · นับเฉพาะสัปดาห์ที่ครบ 5 วัน · ถ้าเท่ากันให้วันแรก'
                    />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.rows.map((r) => (
                  <TableRow key={r.weekday} className='tabular-nums'>
                    <TableCell className='font-medium'>
                      {WEEKDAY_LABEL[r.weekday]}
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
                      className={`text-right ${cellTone(pct(r.weekHigh), cols!.high)}`}
                    >
                      {p(pct(r.weekHigh))}
                    </TableCell>
                    <TableCell
                      className={`text-right ${cellTone(pct(r.weekLow), cols!.low)}`}
                    >
                      {p(pct(r.weekLow))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className='-mt-2 text-xs text-muted-foreground'>
              พื้นเหลือง = ค่าสูงสุดของคอลัมน์ · ถ้าราคาเดินแบบสุ่ม (จำลอง)
              จันทร์และศุกร์จะเป็น High/Low ของสัปดาห์ราว 30%
              ส่วนอังคารถึงพฤหัสราว 13–14%
              เพราะวันต้นและท้ายสัปดาห์มีโอกาสเป็นจุดสุดอยู่แล้ว
              ให้ดูว่าเกินหรือต่ำกว่าค่านี้
              {phaseFiltered &&
                ' · กรองเฟสอยู่: ตารางนับเฉพาะวันที่อยู่ในเฟสนั้น ส่วนการ์ดสรุปจันทร์/ศุกร์/Gap และประวัติ นับสัปดาห์ตามเฟสของวันแรกของสัปดาห์'}
            </p>

            <div className='flex flex-col gap-2'>
              <h4 className='text-sm font-semibold'>
                วันจันทร์กำหนดสัปดาห์ไหม
              </h4>
              <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5'>
                <RatioTile
                  label='High จันทร์ถูกเบรก'
                  tip='อังคารถึงศุกร์มีวันที่ High สูงกว่า High ของจันทร์'
                  r={stats.monday.highBroken}
                />
                <RatioTile
                  label='Low จันทร์ถูกเบรก'
                  tip='อังคารถึงศุกร์มีวันที่ Low ต่ำกว่า Low ของจันทร์'
                  r={stats.monday.lowBroken}
                />
                <RatioTile
                  label='เบรกทั้งสองฝั่ง'
                  tip='ทั้ง High และ Low ของจันทร์ถูกเบรกในสัปดาห์เดียวกัน'
                  r={stats.monday.bothBroken}
                />
                <RatioTile
                  label='ไม่ถูกเบรกเลย'
                  tip='ทั้งสัปดาห์อยู่ในกรอบ High/Low ของวันจันทร์'
                  r={stats.monday.neitherBroken}
                />
                <RatioTile
                  label='จันทร์ทิศเดียวกับสัปดาห์'
                  tip='จันทร์เขียวแล้วสัปดาห์ปิดสูงกว่า Open จันทร์ หรือจันทร์แดงแล้วสัปดาห์ปิดต่ำกว่า (ไม่นับวันที่ Open = Close)'
                  r={stats.monday.sameAsWeek}
                />
              </div>
            </div>

            <div className='flex flex-col gap-2'>
              <h4 className='text-sm font-semibold'>
                วันศุกร์กลับตัวหรือไปต่อ
              </h4>
              <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
                <RatioTile
                  label='ศุกร์สวนทิศ จ.–พฤ.'
                  tip='ทิศของศุกร์ (Close เทียบ Open) ตรงข้ามกับทิศจาก Open จันทร์ถึง Close วันก่อนศุกร์'
                  r={stats.friday.againstMonThu}
                />
                <RatioTile
                  label='ศุกร์ปิดใกล้ High สัปดาห์'
                  tip={`Close ศุกร์อยู่ใน ${NEAR_EXTREME * 100}% บนของ range ทั้งสัปดาห์`}
                  r={stats.friday.closeNearHigh}
                />
                <RatioTile
                  label='ศุกร์ปิดใกล้ Low สัปดาห์'
                  tip={`Close ศุกร์อยู่ใน ${NEAR_EXTREME * 100}% ล่างของ range ทั้งสัปดาห์`}
                  r={stats.friday.closeNearLow}
                />
              </div>
            </div>

            <div className='flex flex-col gap-2'>
              <h4 className='text-sm font-semibold'>Gap วันจันทร์</h4>
              <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                <ValueTile
                  label='Gap เฉลี่ย'
                  tip='|Open จันทร์ − Close วันสุดท้ายของสัปดาห์ก่อน| เฉลี่ย'
                  value={
                    stats.gap.avgAbs === null
                      ? '–'
                      : `${n(stats.gap.avgAbs)} จุด`
                  }
                  sub={`${p(stats.gap.avgAbsPct, 3)} ของราคา`}
                />
                <ValueTile
                  label='Gap ขึ้น / ลง'
                  tip='จำนวนสัปดาห์ที่จันทร์เปิดสูงกว่า / ต่ำกว่า Close ศุกร์'
                  value={`${n(stats.gap.up)} / ${n(stats.gap.down)}`}
                  sub={`จาก ${n(stats.gap.count)} สัปดาห์ที่มี gap`}
                />
                <RatioTile
                  label='Gap ถูกปิดในวันจันทร์'
                  tip='วันจันทร์ราคาวิ่งกลับไปแตะ Close ของศุกร์ก่อนหน้า'
                  r={stats.gap.filled}
                />
                <RatioTile
                  label={`Gap ≥${n(BIG_GAP_POINTS)} จุด ถูกปิด`}
                  tip={`เฉพาะ gap ตั้งแต่ ${n(BIG_GAP_POINTS)} จุดขึ้นไป`}
                  r={stats.gap.bigFilled}
                />
              </div>
            </div>

            <GroupHistory
              title='ประวัติรายสัปดาห์'
              unit='สัปดาห์'
              groups={stats.history}
              filters={WEEK_FILTERS}
              slotLabels={['จ', 'อ', 'พ', 'พฤ', 'ศ']}
              summaryLabel='W1'
              dateLabel={weekLabel}
              incompleteLabel={(g, latest) =>
                latest ? 'ยังไม่จบสัปดาห์' : `มี ${g.bars.length} วัน (วันหยุด)`
              }
              legend='H / L = วันที่ทำ High / Low ของสัปดาห์ · เส้นประม่วง = High/Low วันจันทร์ · แท่งขวาบนพื้นเทา = W1 สรุปจากจันทร์ถึงศุกร์ · ตัวกรอง High/Low นับเฉพาะสัปดาห์ที่ครบ 5 วัน'
              onPick={(g) => onPick(g.bars[0].index)}
              phaseOf={phaseOf}
              phasePrefix='เปิดสัปดาห์ '
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
