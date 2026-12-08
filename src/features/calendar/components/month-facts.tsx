import { cn } from '@/lib/utils'
import { formatMoney, profitClass } from '@/features/trades/lib/format'
import { type DayStats } from '../lib/daily'

const shortDay = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
})

function dayLabel(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return shortDay.format(new Date(Date.UTC(y, m - 1, d)))
}

/** One line under the month title: green/red days, best and worst day. */
export function MonthFacts({ days }: { days: DayStats[] }) {
  const greenDays = days.filter((d) => d.net > 0).length
  const redDays = days.filter((d) => d.net < 0).length
  const best = days.reduce<DayStats | null>(
    (b, d) => (d.net > 0 && (b === null || d.net > b.net) ? d : b),
    null
  )
  const worst = days.reduce<DayStats | null>(
    (w, d) => (d.net < 0 && (w === null || d.net < w.net) ? d : w),
    null
  )

  if (!days.length) {
    return (
      <p className='text-sm text-muted-foreground'>ไม่มีเทรดที่ปิดในเดือนนี้</p>
    )
  }

  return (
    <div className='flex flex-wrap gap-2 text-sm'>
      <Fact label='วันได้ / วันเสีย'>
        <span className={profitClass(1)}>{greenDays}</span>
        {' / '}
        <span className={profitClass(-1)}>{redDays}</span>
        <span className='text-muted-foreground'> จาก {days.length} วัน</span>
      </Fact>
      {best && (
        <Fact label='วันที่ดีที่สุด'>
          <span className={profitClass(best.net)}>{formatMoney(best.net)}</span>
          <span className='text-muted-foreground'> {dayLabel(best.key)}</span>
        </Fact>
      )}
      {worst && (
        <Fact label='วันที่แย่ที่สุด'>
          <span className={profitClass(worst.net)}>
            {formatMoney(worst.net)}
          </span>
          <span className='text-muted-foreground'> {dayLabel(worst.key)}</span>
        </Fact>
      )}
    </div>
  )
}

function Fact({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-md border bg-muted/40 px-2.5 py-1 tabular-nums',
        className
      )}
    >
      <span className='me-1.5 text-xs text-muted-foreground'>{label}</span>
      <span className='font-semibold'>{children}</span>
    </div>
  )
}
