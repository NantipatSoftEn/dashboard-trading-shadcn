import { cn } from '@/lib/utils'
import { formatMoney, profitClass } from '@/features/trades/lib/format'
import {
  type CalendarCell,
  type DayStats,
  type Month,
  monthWeeks,
  sumDays,
} from '../lib/daily'
import { dayTone, formatCompactMoney } from '../lib/format'

const WEEKDAYS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']

type PnlCalendarProps = {
  month: Month
  days: Map<string, DayStats>
  today: string
  onSelectDay: (stats: DayStats) => void
}

/** Month grid, Monday first, with a week total at the end of each row. */
export function PnlCalendar({
  month,
  days,
  today,
  onSelectDay,
}: PnlCalendarProps) {
  const weeks = monthWeeks(month)

  return (
    <div className='overflow-hidden rounded-xl border'>
      <div className='grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.1fr)] border-b bg-muted/40 text-center text-xs font-medium text-muted-foreground'>
        {WEEKDAYS.map((d, i) => (
          <div key={d} className={cn('py-2', i >= 5 && 'opacity-60')}>
            {d}
          </div>
        ))}
        <div className='border-s py-2'>
          <span className='sm:hidden'>รวม</span>
          <span className='hidden sm:inline'>รวมสัปดาห์</span>
        </div>
      </div>

      {weeks.map((week) => {
        const inMonthDays = week
          .filter((c) => c.inMonth)
          .map((c) => days.get(c.key))
        const total = sumDays(inMonthDays)
        return (
          <div
            key={week[0].key}
            className='grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.1fr)] border-b last:border-b-0'
          >
            {week.map((cell) => (
              <DayCell
                key={cell.key}
                cell={cell}
                stats={cell.inMonth ? days.get(cell.key) : undefined}
                isToday={cell.key === today}
                onSelect={onSelectDay}
              />
            ))}
            <div
              className={cn(
                'flex min-h-16 min-w-0 flex-col items-end justify-center gap-0.5 border-s bg-muted/30 p-1 sm:min-h-24 sm:p-2',
                dayTone(total.net, total.trades)
              )}
            >
              {total.trades ? (
                <PnlAmount net={total.net} trades={total.trades} bold />
              ) : (
                <span className='text-xs text-muted-foreground'>—</span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function DayCell({
  cell,
  stats,
  isToday,
  onSelect,
}: {
  cell: CalendarCell
  stats: DayStats | undefined
  isToday: boolean
  onSelect: (stats: DayStats) => void
}) {
  const base = cn(
    'flex min-h-16 min-w-0 flex-col justify-between gap-1 border-e p-1 text-start sm:min-h-24 sm:p-2',
    !cell.inMonth && 'bg-muted/20 text-muted-foreground/40',
    cell.inMonth &&
      cell.weekend &&
      !stats &&
      'bg-muted/40 text-muted-foreground/60'
  )
  const dayNumber = (
    <span
      className={cn(
        'flex size-6 items-center justify-center rounded-full text-xs',
        isToday && 'bg-primary font-semibold text-primary-foreground'
      )}
    >
      {cell.day}
    </span>
  )

  if (!stats) {
    return <div className={base}>{dayNumber}</div>
  }

  return (
    <button
      type='button'
      onClick={() => onSelect(stats)}
      className={cn(
        base,
        dayTone(stats.net, stats.trades),
        'cursor-pointer transition-colors hover:ring-2 hover:ring-ring/40 hover:ring-inset focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset'
      )}
      aria-label={`${cell.key} กำไรสุทธิ ${formatMoney(stats.net)} จาก ${stats.trades} ไม้`}
    >
      {dayNumber}
      <span className='self-end'>
        <PnlAmount net={stats.net} trades={stats.trades} />
      </span>
    </button>
  )
}

function PnlAmount({
  net,
  trades,
  bold,
}: {
  net: number
  trades: number
  bold?: boolean
}) {
  return (
    <span className='flex flex-col items-end leading-tight'>
      <span
        className={cn(
          'text-[10px] tracking-tighter tabular-nums sm:text-sm sm:tracking-normal',
          bold ? 'font-bold' : 'font-semibold',
          profitClass(net)
        )}
      >
        <span className='sm:hidden'>{formatCompactMoney(net)}</span>
        <span className='hidden sm:inline'>{formatMoney(net)}</span>
      </span>
      <span className='text-[10px] text-muted-foreground sm:text-xs'>
        {trades} ไม้
      </span>
    </span>
  )
}
