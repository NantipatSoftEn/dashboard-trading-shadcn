import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  formatLots,
  formatMoney,
  formatR,
  profitClass,
} from '@/features/trades/lib/format'
import { type DayStats } from '../lib/daily'
import { formatDayKey, formatTime } from '../lib/format'

type DayTradesSheetProps = {
  day: DayStats | null
  currency?: string | null
  onOpenChange: (open: boolean) => void
}

/** Side panel with the trades closed on one day. */
export function DayTradesSheet({
  day,
  currency,
  onOpenChange,
}: DayTradesSheetProps) {
  const winRate = day && day.trades ? (day.wins / day.trades) * 100 : null

  return (
    <Sheet open={day !== null} onOpenChange={onOpenChange}>
      <SheetContent className='w-full gap-0 sm:max-w-xl'>
        {day && (
          <>
            <SheetHeader>
              <SheetTitle>{formatDayKey(day.key)}</SheetTitle>
              <SheetDescription>เทรดที่ปิดในวันนี้ (เวลาไทย)</SheetDescription>
            </SheetHeader>

            <div className='grid grid-cols-3 gap-2 px-4 pb-4'>
              <Figure
                label='กำไรสุทธิ'
                value={formatMoney(day.net)}
                note={currency ?? undefined}
                valueClass={profitClass(day.net)}
              />
              <Figure
                label='อัตราชนะ'
                value={winRate === null ? '—' : `${winRate.toFixed(0)}%`}
                note={`ชนะ ${day.wins} · แพ้ ${day.losses}`}
              />
              <Figure
                label='R รวม'
                value={day.rCount ? formatR(day.totalR) : '—'}
                note={`จาก ${day.rCount} ไม้ที่ตั้ง SL`}
                valueClass={day.rCount ? profitClass(day.totalR) : undefined}
              />
            </div>

            <div className='flex-1 overflow-y-auto border-t px-2'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>เปิด–ปิด</TableHead>
                    <TableHead>คู่เงิน</TableHead>
                    <TableHead className='text-end'>Lot</TableHead>
                    <TableHead className='text-end'>กำไร/ขาดทุน</TableHead>
                    <TableHead className='text-end'>R</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {day.positions.map((p) => (
                    <TableRow key={`${p.account_login}-${p.position_id}`}>
                      <TableCell className='whitespace-nowrap text-muted-foreground tabular-nums'>
                        {formatTime(p.open_time)}–{formatTime(p.close_time)}
                      </TableCell>
                      <TableCell>
                        <div className='flex items-center gap-1.5'>
                          <span className='font-medium'>{p.symbol ?? '—'}</span>
                          <Badge
                            variant={p.side === 'buy' ? 'default' : 'secondary'}
                            className='px-1.5 py-0 text-[10px]'
                          >
                            {p.side === 'buy' ? 'Buy' : 'Sell'}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className='text-end tabular-nums'>
                        {formatLots(p.volume)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-end font-medium tabular-nums',
                          profitClass(p.net_profit)
                        )}
                      >
                        {formatMoney(p.net_profit)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-end tabular-nums',
                          profitClass(p.r_multiple)
                        )}
                      >
                        {formatR(p.r_multiple)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Figure({
  label,
  value,
  note,
  valueClass,
}: {
  label: string
  value: string
  note?: string
  valueClass?: string
}) {
  return (
    <div className='rounded-lg border p-3'>
      <p className='text-xs text-muted-foreground'>{label}</p>
      <p className={cn('text-lg font-bold tabular-nums', valueClass)}>
        {value}
      </p>
      {note && <p className='text-[11px] text-muted-foreground'>{note}</p>}
    </div>
  )
}
