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
  formatThaiWindow,
  marketStatus,
} from '@/features/market-hours/lib/markets'
import {
  formatCurrency,
  formatMoney,
  profitClass,
} from '@/features/trades/lib/format'
import {
  type MarketSession,
  type SessionStats,
  formatDuration,
} from '../lib/sessions'

/** Open–close of a market in Thai time today (or its next trading day), e.g. "15:00–24:00". */
function thaiHours(session: MarketSession) {
  return formatThaiWindow(marketStatus(session, new Date()).window)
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
      <SessionHighlights stats={stats} currency={currency} />
      <Card className='py-0'>
        <CardContent className='px-0'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className='ps-4'>Session</TableHead>
                <TableHead className='text-end'>Trades</TableHead>
                <TableHead>Win Rate</TableHead>
                <TableHead className='text-end'>กำไรรวม{cur}</TableHead>
                <TableHead className='text-end'>ขาดทุนรวม{cur}</TableHead>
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
                        className='flex size-7 items-center justify-center rounded-full text-[10px] font-bold text-white'
                        style={{ backgroundColor: s.session.color }}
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
                  <Money
                    value={s.wins ? s.grossProfit : null}
                    note={s.wins ? `${s.wins} ไม้` : undefined}
                  />
                  <Money
                    value={s.losses ? s.grossLoss : null}
                    note={s.losses ? `${s.losses} ไม้` : undefined}
                  />
                  <Money value={s.trades ? s.netProfit : null} bold />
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
        ไม้หนึ่งนับเข้าทุกตลาดที่เปิดอยู่ตอนเปิดไม้
        (เวลาเปิด-ปิดเดียวกับหน้าเวลาตลาด ตามเวลาท้องถิ่นของแต่ละตลาด ปรับ
        daylight saving ให้เอง ปิดเสาร์-อาทิตย์) ช่วงที่ตลาดซ้อนกันจึงนับมากกว่า
        1 ครั้ง เวลาในตารางเป็นเวลาไทยของวันนี้ กำไรรวม = ผลรวมไม้ที่ชนะ
        ขาดทุนรวม = ผลรวมไม้ที่แพ้ (หลังหักค่าคอม swap ค่าธรรมเนียม)
      </p>
    </div>
  )
}

function Money({
  value,
  note,
  bold,
}: {
  value: number | null
  note?: string
  bold?: boolean
}) {
  return (
    <TableCell
      className={cn(
        'text-end tabular-nums',
        profitClass(value),
        bold && 'font-semibold'
      )}
    >
      {value === null ? '—' : formatMoney(value)}
      {note && (
        <div className='text-xs font-normal text-muted-foreground'>{note}</div>
      )}
    </TableCell>
  )
}

/** Which sessions made and lost the most, as two short lines above the table. */
function SessionHighlights({
  stats,
  currency,
}: {
  stats: SessionStats[]
  currency: string | null
}) {
  const traded = stats.filter((s) => s.trades > 0)
  if (!traded.length) return null
  const money = (v: number) => formatCurrency(v, currency)
  const byNet = [...traded].sort((a, b) => b.netProfit - a.netProfit)
  const profitable = byNet.filter((s) => s.netProfit > 0)
  const losing = byNet.filter((s) => s.netProfit < 0).reverse()
  const mostProfit = [...traded].sort(
    (a, b) => b.grossProfit - a.grossProfit
  )[0]
  const mostLoss = [...traded].sort((a, b) => a.grossLoss - b.grossLoss)[0]
  const names = (xs: SessionStats[]) =>
    xs.map((s) => `${s.session.name} (${money(s.netProfit)})`).join(', ')
  return (
    <div className='grid gap-2 sm:grid-cols-2'>
      <div className='rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm'>
        <div className='font-medium text-emerald-700 dark:text-emerald-400'>
          Session ที่ทำกำไร (Net บวก)
        </div>
        <div className='mt-1'>
          {profitable.length ? names(profitable) : '—'}
        </div>
        {mostProfit.grossProfit > 0 && (
          <div className='mt-1 text-xs text-muted-foreground'>
            กำไรรวมสูงสุด: {mostProfit.session.name}{' '}
            {money(mostProfit.grossProfit)}
          </div>
        )}
      </div>
      <div className='rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm'>
        <div className='font-medium text-red-700 dark:text-red-400'>
          Session ที่ขาดทุน (Net ลบ)
        </div>
        <div className='mt-1'>{losing.length ? names(losing) : '—'}</div>
        {mostLoss.grossLoss < 0 && (
          <div className='mt-1 text-xs text-muted-foreground'>
            ขาดทุนรวมมากสุด: {mostLoss.session.name} {money(mostLoss.grossLoss)}
          </div>
        )}
      </div>
    </div>
  )
}
