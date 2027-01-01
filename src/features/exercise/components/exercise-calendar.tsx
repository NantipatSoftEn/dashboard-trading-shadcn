import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  type CalendarCell,
  type Month,
  monthWeeks,
} from '@/features/calendar/lib/daily'
import {
  type ExerciseSession,
  formatDuration,
  formatHm,
  formatKm,
  sumSessions,
  type Totals,
} from '../lib/sessions'

const WEEKDAYS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']
const GRID = 'grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.1fr)] border-b'

type ExerciseCalendarProps = {
  month: Month
  days: Map<string, ExerciseSession[]>
  today: string
  goalKm: number
  onSelectDay: (day: string) => void
}

/**
 * Month grid, Monday first. Week totals cover the whole week, also the days
 * that fall in the month before or after, so they match the weekly goal.
 */
export function ExerciseCalendar({
  month,
  days,
  today,
  goalKm,
  onSelectDay,
}: ExerciseCalendarProps) {
  return (
    <div className='overflow-hidden rounded-xl border'>
      <div
        className={cn(
          GRID,
          'bg-muted/40 text-center text-xs font-medium text-muted-foreground'
        )}
      >
        {WEEKDAYS.map((d) => (
          <div key={d} className='py-2'>
            {d}
          </div>
        ))}
        <div className='border-s py-2'>
          <span className='sm:hidden'>รวม</span>
          <span className='hidden sm:inline'>รวมสัปดาห์</span>
        </div>
      </div>

      {monthWeeks(month).map((week) => {
        const total = sumSessions(week.flatMap((c) => days.get(c.key) ?? []))
        const reached = total.count > 0 && total.km >= goalKm
        return (
          <div key={week[0].key} className={cn(GRID, 'last:border-b-0')}>
            {week.map((cell) => (
              <DayCell
                key={cell.key}
                cell={cell}
                total={sumSessions(days.get(cell.key) ?? [])}
                today={today}
                onSelect={onSelectDay}
              />
            ))}
            <div className='flex min-h-16 min-w-0 flex-col items-end justify-center gap-0.5 border-s bg-muted/30 p-1 sm:min-h-24 sm:p-2'>
              {total.count ? (
                <>
                  {reached && (
                    <Check
                      className='size-4 text-emerald-600 dark:text-emerald-400'
                      aria-label='ถึงเป้า'
                    />
                  )}
                  <Amount total={total} bold />
                </>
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
  total,
  today,
  onSelect,
}: {
  cell: CalendarCell
  total: Totals
  today: string
  onSelect: (day: string) => void
}) {
  const className = cn(
    'flex min-h-16 min-w-0 flex-col justify-between gap-1 border-e p-1 text-start sm:min-h-24 sm:p-2',
    total.count > 0 && 'bg-emerald-500/10 dark:bg-emerald-500/15',
    !cell.inMonth && 'opacity-50'
  )
  const dayNumber = (
    <span
      className={cn(
        'flex size-6 items-center justify-center rounded-full text-xs',
        cell.key === today && 'bg-primary font-semibold text-primary-foreground'
      )}
    >
      {cell.day}
    </span>
  )
  if (cell.key > today) return <div className={className}>{dayNumber}</div>

  return (
    <button
      type='button'
      onClick={() => onSelect(cell.key)}
      className={cn(
        className,
        'cursor-pointer transition-colors hover:ring-2 hover:ring-ring/40 hover:ring-inset focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset'
      )}
      aria-label={
        total.count
          ? `${cell.key} ${formatKm(total.km)} กม. ${formatDuration(total.seconds)}`
          : `${cell.key} ยังไม่มีบันทึก`
      }
    >
      {dayNumber}
      {total.count > 0 && (
        <span className='self-end'>
          <Amount total={total} />
        </span>
      )}
    </button>
  )
}

function Amount({ total, bold }: { total: Totals; bold?: boolean }) {
  return (
    <span className='flex flex-col items-end leading-tight tabular-nums'>
      <span
        className={cn(
          'text-xs sm:text-sm',
          bold ? 'font-bold' : 'font-semibold'
        )}
      >
        {formatKm(total.km)}
        <span className='hidden sm:inline'> กม.</span>
      </span>
      <span className='text-[10px] text-muted-foreground sm:text-xs'>
        {formatHm(total.seconds)}
        <span className='hidden sm:inline'> ชม.</span>
      </span>
    </span>
  )
}
