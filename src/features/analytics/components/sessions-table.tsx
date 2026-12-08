import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatMoney, profitClass } from '@/features/trades/lib/format'
import {
  CLOSE_HOUR,
  OPEN_HOUR,
  type MarketSession,
  type SessionStats,
  formatDuration,
} from '../lib/sessions'

const thaiTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Today's open–close of a market in Thai time, e.g. "15:00–24:00". */
function thaiHours(session: MarketSession, now = new Date()) {
  // Find the UTC hours today when the market's local clock reads OPEN_HOUR and CLOSE_HOUR
  const localHour = new Intl.DateTimeFormat('en-GB', {
    timeZone: session.timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  })
  const base = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  )
  const find = (h: number, from: number) => {
    for (let k = 0; k < 48; k++) {
      const t = new Date(from + k * 3600_000)
      if (Number(localHour.format(t)) === h) return t
    }
    return null
  }
  const open = find(OPEN_HOUR, base)
  const close = open && find(CLOSE_HOUR, open.getTime())
  if (!open || !close) return ''
  const fmt = (t: Date) => thaiTime.format(t).replace(/^00:/, '24:')
  return `${thaiTime.format(open)}–${fmt(close)}`
}

const flagColors: Record<MarketSession['id'], string> = {
  sydney: 'bg-blue-800 text-white',
  tokyo: 'bg-white text-red-600 ring-1 ring-border',
  london: 'bg-blue-900 text-white',
  newyork: 'bg-red-700 text-white',
}

type SessionsTableProps = {
  stats: SessionStats[]
  currency: string | null
}

/** Results per trading session (Sydney, Tokyo, London, New York). */
export function SessionsTable({ stats, currency }: SessionsTableProps) {
  const cur = currency ? ` (${currency})` : ''
  return (
    <div className='flex flex-col gap-2'>
      <Card className='py-0'>
        <CardContent className='px-0'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='ps-4'>Session</TableHead>
                <TableHead className='text-end'>Trades</TableHead>
                <TableHead>Win Rate</TableHead>
                <TableHead className='text-end'>Net Profit{cur}</TableHead>
                <TableHead className='text-end'>Avg Win{cur}</TableHead>
                <TableHead className='text-end'>Avg Loss{cur}</TableHead>
                <TableHead className='text-end'>Avg Duration</TableHead>
                <TableHead className='pe-4 text-end'>Best Symbol</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.map((s) => (
                <TableRow key={s.session.id}>
                  <TableCell className='ps-4'>
                    <div className='flex items-center gap-2'>
                      <span
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full text-[10px] font-bold',
                          flagColors[s.session.id]
                        )}
                      >
                        {s.session.code}
                      </span>
                      <div>
                        <div className='font-medium'>{s.session.name}</div>
                        <div className='text-xs text-muted-foreground'>
                          {thaiHours(s.session)} น.
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className='text-end tabular-nums'>
                    {s.trades.toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <div className='flex items-center gap-2'>
                      <span className='w-14 tabular-nums'>
                        {s.winRate === null ? '—' : `${s.winRate.toFixed(2)}%`}
                      </span>
                      <span className='h-1.5 w-24 overflow-hidden rounded-full bg-muted'>
                        <span
                          className='block h-full rounded-full bg-emerald-500'
                          style={{ width: `${s.winRate ?? 0}%` }}
                        />
                      </span>
                    </div>
                  </TableCell>
                  <Money value={s.trades ? s.netProfit : null} />
                  <Money value={s.avgWin} />
                  <Money value={s.avgLoss} />
                  <TableCell className='text-end tabular-nums'>
                    {formatDuration(s.avgDurationMs)}
                  </TableCell>
                  <TableCell className='pe-4 text-end'>
                    {s.bestSymbol ?? '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className='text-xs text-muted-foreground'>
        ไม้หนึ่งนับเข้าทุกตลาดที่เปิดอยู่ตอนเปิดไม้ (ตลาดเปิด{' '}
        {String(OPEN_HOUR).padStart(2, '0')}:00–{CLOSE_HOUR}:00 ตามเวลาท้องถิ่น
        ปรับ daylight saving ให้เอง) ช่วงที่ตลาดซ้อนกันจึงนับมากกว่า 1 ครั้ง
        เวลาในตารางเป็นเวลาไทยของวันนี้
      </p>
    </div>
  )
}

function Money({ value }: { value: number | null }) {
  return (
    <TableCell className={cn('text-end tabular-nums', profitClass(value))}>
      {value === null ? '—' : formatMoney(value)}
    </TableCell>
  )
}
