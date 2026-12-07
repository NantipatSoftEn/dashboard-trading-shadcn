import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatMoney, profitClass } from '@/features/trades/lib/format'
import { type DayStats } from '../lib/daily'
import { formatDayKey } from '../lib/format'

type MonthSummaryProps = {
  /** The month's trading days */
  days: DayStats[]
  currency?: string | null
}

export function MonthSummary({ days, currency }: MonthSummaryProps) {
  const net = days.reduce((sum, d) => sum + d.net, 0)
  const trades = days.reduce((sum, d) => sum + d.trades, 0)
  const greenDays = days.filter((d) => d.net > 0).length
  const redDays = days.filter((d) => d.net < 0).length
  const best = days.reduce<DayStats | null>(
    (b, d) => (b === null || d.net > b.net ? d : b),
    null
  )
  const worst = days.reduce<DayStats | null>(
    (w, d) => (w === null || d.net < w.net ? d : w),
    null
  )
  const shortDay = (d: DayStats | null) =>
    d ? formatDayKey(d.key).replace(/^วัน\S+ที่ /, '') : ''

  return (
    <div className='grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4'>
      <Stat
        title='กำไร/ขาดทุนเดือนนี้'
        value={formatMoney(net)}
        valueClass={profitClass(net)}
        note={`${currency ?? ''} · ${trades} ไม้`.replace(/^ · /, '')}
      />
      <Stat
        title='วันได้ / วันเสีย'
        value={`${greenDays} / ${redDays}`}
        note={`เทรดทั้งหมด ${days.length} วัน`}
      />
      <Stat
        title='วันที่ดีที่สุด'
        value={best && best.net > 0 ? formatMoney(best.net) : '—'}
        valueClass={best && best.net > 0 ? profitClass(best.net) : undefined}
        note={best && best.net > 0 ? shortDay(best) : 'ยังไม่มีวันที่กำไร'}
      />
      <Stat
        title='วันที่แย่ที่สุด'
        value={worst && worst.net < 0 ? formatMoney(worst.net) : '—'}
        valueClass={worst && worst.net < 0 ? profitClass(worst.net) : undefined}
        note={worst && worst.net < 0 ? shortDay(worst) : 'ยังไม่มีวันที่ขาดทุน'}
      />
    </div>
  )
}

function Stat({
  title,
  value,
  note,
  valueClass,
}: {
  title: string
  value: string
  note: string
  valueClass?: string
}) {
  return (
    <Card className='gap-2'>
      <CardHeader>
        <CardTitle className='text-sm font-medium text-muted-foreground'>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div
          className={`text-lg font-bold tabular-nums sm:text-2xl ${valueClass ?? ''}`}
        >
          {value}
        </div>
        <p className='text-xs text-muted-foreground'>{note}</p>
      </CardContent>
    </Card>
  )
}
