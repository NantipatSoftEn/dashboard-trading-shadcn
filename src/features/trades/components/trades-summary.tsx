import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { type Position, type TradingAccount } from '../data/types'
import { formatCurrency, formatLots, profitClass } from '../lib/format'
import { computeTradeStats } from '../lib/stats'

type TradesSummaryProps = {
  positions: Position[]
  /** Accounts in view: Equity and Balance are their sum as of the last sync */
  accounts: TradingAccount[]
  currency?: string | null
}

const ratio = (v: number | null) => (v === null ? '—' : v.toFixed(2))

export function TradesSummary({
  positions,
  accounts,
  currency,
}: TradesSummaryProps) {
  const s = computeTradeStats(positions)
  const sumOf = (key: 'equity' | 'balance') =>
    accounts.some((a) => a[key] !== null)
      ? accounts.reduce((t, a) => t + (a[key] ?? 0), 0)
      : null
  const money = (v: number | null) => formatCurrency(v, currency)

  return (
    <Card className='gap-4'>
      <CardHeader>
        <CardTitle className='text-lg'>Statistics</CardTitle>
      </CardHeader>
      <CardContent className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
        <Stat
          label='Equity'
          info='มูลค่าพอร์ตรวมไม้ที่ยังเปิดอยู่ จาก MT5 ตอน sync ล่าสุด ไม่เปลี่ยนตามตัวกรอง'
          value={money(sumOf('equity'))}
        />
        <Stat
          label='Balance'
          info='ยอดเงินในบัญชี (ไม่รวมไม้ที่ยังเปิด) จาก MT5 ตอน sync ล่าสุด ไม่เปลี่ยนตามตัวกรอง'
          value={money(sumOf('balance'))}
        />
        <Stat
          label='Net P&L'
          info='กำไรสุทธิรวมของไม้ที่ปิดแล้ว หักค่าคอม swap และค่าธรรมเนียมแล้ว'
          value={money(s.netProfit)}
          valueClass={profitClass(s.netProfit)}
        />
        <Stat
          label='Win rate'
          info='ไม้ที่กำไรสุทธิ > 0 ÷ จำนวนไม้ที่ปิดแล้วทั้งหมด (ไม้เสมอนับรวมในตัวหาร)'
          value={s.winRate === null ? '—' : `${s.winRate.toFixed(2)} %`}
          valueClass={profitClass(s.winRate)}
        />
        <Stat
          label='Average profit'
          info='กำไรสุทธิเฉลี่ยของไม้ที่ชนะ'
          value={money(s.avgProfit)}
          valueClass={profitClass(s.avgProfit)}
        />
        <Stat
          label='Average loss'
          info='ขาดทุนสุทธิเฉลี่ยของไม้ที่แพ้'
          value={money(s.avgLoss)}
          valueClass={profitClass(s.avgLoss)}
        />
        <Stat
          label='Number of trades'
          info={`จำนวนไม้ที่ปิดแล้ว · ชนะ ${s.wins} · แพ้ ${s.losses} · เสมอ ${s.trades - s.wins - s.losses}`}
          value={s.trades.toLocaleString()}
        />
        <Stat
          label='Lots'
          info='ขนาด lot รวมของไม้ที่ปิดแล้ว'
          value={formatLots(s.lots)}
        />
        <Stat
          label='Sharpe Ratio'
          info='กำไรสุทธิเฉลี่ยต่อไม้ ÷ ส่วนเบี่ยงเบนมาตรฐานของกำไรต่อไม้ (คิดต่อไม้ ไม่ annualize) ยิ่งสูงยิ่งได้กำไรสม่ำเสมอ'
          value={ratio(s.sharpe)}
        />
        <Stat
          label='Average RRR'
          info='กำไรเฉลี่ยของไม้ที่ชนะ ÷ ขาดทุนเฉลี่ยของไม้ที่แพ้ (คิดจากผลจริง ไม่ใช้ SL)'
          value={ratio(s.avgRrr)}
        />
        <Stat
          label='Expectancy'
          info='กำไรสุทธิที่คาดได้ต่อไม้ = กำไรสุทธิรวม ÷ จำนวนไม้'
          value={money(s.expectancy)}
          valueClass={profitClass(s.expectancy)}
        />
        <Stat
          label='Profit factor'
          info='กำไรรวมของไม้ที่ชนะ ÷ ขาดทุนรวมของไม้ที่แพ้ มากกว่า 1 คือระบบทำกำไร'
          value={ratio(s.profitFactor)}
        />
      </CardContent>
    </Card>
  )
}

function Stat({
  label,
  info,
  value,
  valueClass,
  className,
}: {
  label: string
  info: string
  value: string
  valueClass?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-1 rounded-lg bg-muted/60 px-2 py-4 text-center',
        className
      )}
    >
      <div className='flex items-center gap-1 text-xs text-muted-foreground sm:text-sm'>
        {label}
        <Popover>
          <PopoverTrigger
            className='rounded-full text-muted-foreground hover:text-foreground'
            aria-label={`${label} คืออะไร`}
          >
            <Info className='size-4' />
          </PopoverTrigger>
          <PopoverContent className='w-64 text-sm'>{info}</PopoverContent>
        </Popover>
      </div>
      <div className={cn('text-lg font-bold tabular-nums', valueClass)}>
        {value}
      </div>
    </div>
  )
}
