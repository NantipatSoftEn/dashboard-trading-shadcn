import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { type Position } from '../data/types'
import { formatMoney, formatR, profitClass } from '../lib/format'

type TradesSummaryProps = {
  positions: Position[]
  currency?: string | null
}

export function TradesSummary({ positions, currency }: TradesSummaryProps) {
  const closed = positions.filter((p) => p.status === 'closed')
  const wins = closed.filter((p) => p.net_profit > 0).length
  const losses = closed.filter((p) => p.net_profit < 0).length
  const net = closed.reduce((sum, p) => sum + p.net_profit, 0)
  const withR = closed.filter((p) => p.r_multiple !== null)
  const avgR = withR.length
    ? withR.reduce((sum, p) => sum + (p.r_multiple ?? 0), 0) / withR.length
    : null
  const winRate = closed.length ? (wins / closed.length) * 100 : null

  return (
    <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
      <Stat
        title='เทรดที่ปิดแล้ว'
        value={closed.length.toLocaleString()}
        note={`ชนะ ${wins} · แพ้ ${losses}`}
      />
      <Stat
        title='กำไร/ขาดทุนสุทธิ'
        value={formatMoney(net)}
        valueClass={profitClass(net)}
        note={
          currency ? `${currency} · หักค่าคอมและ swap แล้ว` : 'หักค่าคอมและ swap แล้ว'
        }
      />
      <Stat
        title='อัตราชนะ'
        value={winRate === null ? '—' : `${winRate.toFixed(1)}%`}
        note='นับจากกำไรสุทธิ > 0'
      />
      <Stat
        title='R เฉลี่ย'
        value={formatR(avgR)}
        valueClass={profitClass(avgR)}
        note={`จาก ${withR.length} เทรดที่ตั้ง SL ตอนเปิด`}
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
        <div className={`text-2xl font-bold tabular-nums ${valueClass ?? ''}`}>
          {value}
        </div>
        <p className='text-xs text-muted-foreground'>{note}</p>
      </CardContent>
    </Card>
  )
}
