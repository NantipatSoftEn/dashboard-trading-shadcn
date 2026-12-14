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
import {
  formatCurrency,
  formatMoney,
  profitClass,
} from '@/features/trades/lib/format'
import {
  MIN_TRADES_FOR_WIN_RATE,
  type WeekdayStats,
  weekdayHighlights,
} from '../lib/weekdays'

type WeekdaysTableProps = {
  stats: WeekdayStats[]
  currency: string | null
}

/** Results per weekday (Monday to Friday) the trades were opened on. */
export function WeekdaysTable({ stats, currency }: WeekdaysTableProps) {
  const cur = currency ? ` (${currency})` : ''
  const h = weekdayHighlights(stats)
  return (
    <div className='flex flex-col gap-2'>
      <div className='grid gap-2 sm:grid-cols-3'>
        <Highlight
          title='Win rate ดีสุด'
          tone='blue'
          s={h.bestWinRate}
          currency={currency}
          empty={`ยังไม่มีวันที่มีอย่างน้อย ${MIN_TRADES_FOR_WIN_RATE} ไม้`}
        />
        <Highlight
          title='กำไรสุทธิมากสุด'
          tone='green'
          s={h.mostProfit}
          currency={currency}
        />
        <Highlight
          title={h.losing ? 'ขาดทุนสุทธิมากสุด' : 'กำไรน้อยสุด'}
          tone={h.losing ? 'red' : 'amber'}
          s={h.worst}
          currency={currency}
        />
      </div>
      <Card className='py-0'>
        <CardContent className='px-0'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='ps-4'>วัน</TableHead>
                <TableHead className='text-end'>Trades</TableHead>
                <TableHead className='text-end'>ชนะ / แพ้</TableHead>
                <TableHead>Win Rate</TableHead>
                <TableHead className='text-end'>Net Profit{cur}</TableHead>
                <TableHead className='text-end'>กำไรรวม{cur}</TableHead>
                <TableHead className='text-end'>ขาดทุนรวม{cur}</TableHead>
                <TableHead className='pe-4 text-end'>
                  เฉลี่ยต่อไม้{cur}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.map((s) => {
                const tag =
                  s === h.bestWinRate
                    ? 'Win rate ดีสุด'
                    : s === h.worst && h.losing
                      ? 'ขาดทุนมากสุด'
                      : null
                return (
                  <TableRow key={s.day.id}>
                    <TableCell className='ps-4 font-medium'>
                      {s.day.name}
                      {tag && (
                        <span
                          className={cn(
                            'ms-2 rounded px-1.5 py-0.5 text-[10px] font-normal',
                            tag === 'Win rate ดีสุด'
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                              : 'bg-red-500/15 text-red-700 dark:text-red-400'
                          )}
                        >
                          {tag}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      {s.trades.toLocaleString()}
                    </TableCell>
                    <TableCell className='text-end tabular-nums'>
                      <span className='text-emerald-600 dark:text-emerald-400'>
                        {s.wins}
                      </span>
                      {' / '}
                      <span className='text-red-600 dark:text-red-400'>
                        {s.losses}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className='flex items-center gap-2'>
                        <span className='w-14 tabular-nums'>
                          {s.winRate === null
                            ? '—'
                            : `${s.winRate.toFixed(2)}%`}
                        </span>
                        <span className='h-1.5 w-24 overflow-hidden rounded-full bg-muted'>
                          <span
                            className='block h-full rounded-full bg-emerald-500'
                            style={{ width: `${s.winRate ?? 0}%` }}
                          />
                        </span>
                      </div>
                    </TableCell>
                    <Money value={s.trades ? s.netProfit : null} bold />
                    <Money value={s.wins ? s.grossProfit : null} />
                    <Money value={s.losses ? s.grossLoss : null} />
                    <Money value={s.avgPerTrade} className='pe-4' />
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className='text-xs text-muted-foreground'>
        ไม้หนึ่งนับเข้าวันที่เปิดไม้ตามเวลาไทย ไม้ที่เปิดเสาร์ 00:00–04:59 น.
        (ตลาดคืนวันศุกร์ของอเมริกา) นับเป็นวันศุกร์
        ช่วงเวลาที่เลือกด้านบนกรองตามเวลาปิดไม้ กล่อง Win rate ดีสุด
        นับเฉพาะวันที่มีอย่างน้อย {MIN_TRADES_FOR_WIN_RATE} ไม้
        ถ้าเท่ากันให้วันที่กำไรสุทธิมากกว่า กำไรทั้งหมดหลังหักค่าคอม swap
        ค่าธรรมเนียม
      </p>
    </div>
  )
}

function Money({
  value,
  bold,
  className,
}: {
  value: number | null
  bold?: boolean
  className?: string
}) {
  return (
    <TableCell
      className={cn(
        'text-end tabular-nums',
        profitClass(value),
        bold && 'font-semibold',
        className
      )}
    >
      {value === null ? '—' : formatMoney(value)}
    </TableCell>
  )
}

const TONES = {
  blue: 'border-sky-500/30 bg-sky-500/5 text-sky-700 dark:text-sky-400',
  green:
    'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400',
  red: 'border-red-500/30 bg-red-500/5 text-red-700 dark:text-red-400',
  amber:
    'border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-400',
}

function Highlight({
  title,
  tone,
  s,
  currency,
  empty = '—',
}: {
  title: string
  tone: keyof typeof TONES
  s: WeekdayStats | null
  currency: string | null
  empty?: string
}) {
  return (
    <div className={cn('rounded-lg border p-3 text-sm', TONES[tone])}>
      <div className='font-medium'>{title}</div>
      {s ? (
        <>
          <div className='mt-1 text-xl font-bold text-foreground'>
            วัน{s.day.name}
          </div>
          <div
            className={cn(
              'font-semibold tabular-nums',
              profitClass(s.netProfit)
            )}
          >
            {formatCurrency(s.netProfit, currency)}
          </div>
          <div className='mt-1 text-xs text-muted-foreground'>
            {s.trades} ไม้ · ชนะ {s.wins} แพ้ {s.losses} · Win rate{' '}
            {s.winRate!.toFixed(2)}%
          </div>
        </>
      ) : (
        <div className='mt-1 text-muted-foreground'>{empty}</div>
      )}
    </div>
  )
}
