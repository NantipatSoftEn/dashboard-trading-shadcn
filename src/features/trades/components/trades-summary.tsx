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
import { averageProfitPerPeriod, type PeriodKind } from '../lib/periods'
import { pipWinLevels } from '../lib/pips'
import { computeTradeStats } from '../lib/stats'

type TradesSummaryProps = {
  positions: Position[]
  /** Equity and Balance come from this account as of its last sync */
  account: TradingAccount
  /** What the trade statistics cover, e.g. the calendar month */
  scope?: string
}

const PERIOD_LABEL: Record<PeriodKind, { title: string; unit: string }> = {
  day: { title: 'ต่อวัน', unit: 'วัน' },
  week: { title: 'ต่อสัปดาห์', unit: 'สัปดาห์' },
  month: { title: 'ต่อเดือน', unit: 'เดือน' },
}

const ratio = (v: number | null) => (v === null ? '—' : v.toFixed(2))

export function TradesSummary({
  positions,
  account,
  scope,
}: TradesSummaryProps) {
  const s = computeTradeStats(positions)
  const pipLevels = pipWinLevels(positions)
  const perPeriod = averageProfitPerPeriod(positions)
  const money = (v: number | null) => formatCurrency(v, account.currency)

  return (
    <Card className='gap-4'>
      <CardHeader>
        <CardTitle className='text-lg'>
          Statistics
          {scope && (
            <span className='ms-2 text-sm font-normal text-muted-foreground'>
              {scope}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
        <Stat
          label='Equity'
          info='มูลค่าพอร์ตรวมไม้ที่ยังเปิดอยู่ จาก MT5 ตอน sync ล่าสุด ไม่เปลี่ยนตามตัวกรองหรือเดือน'
          value={money(account.equity)}
        />
        <Stat
          label='Balance'
          info='ยอดเงินในบัญชี (ไม่รวมไม้ที่ยังเปิด) จาก MT5 ตอน sync ล่าสุด ไม่เปลี่ยนตามตัวกรองหรือเดือน'
          value={money(account.balance)}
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
        <div className='col-span-full space-y-2 pt-1'>
          <div className='flex items-center gap-1 text-sm font-medium'>
            กำไรเฉลี่ย
            <Popover>
              <PopoverTrigger
                className='rounded-full text-muted-foreground hover:text-foreground'
                aria-label='กำไรเฉลี่ยคืออะไร'
              >
                <Info className='size-4' />
              </PopoverTrigger>
              <PopoverContent className='w-64 text-sm'>
                กำไรสุทธิของไม้ที่ปิดแล้ว ÷ จำนวนวัน สัปดาห์
                หรือเดือนที่มีไม้ปิด (ช่วงที่ไม่ได้เทรดไม่นับ)
                วันตามเวลาไทยที่ปิดไม้ เหมือนปฏิทิน สัปดาห์เริ่มวันจันทร์
                ตามตัวกรองที่เลือกอยู่
              </PopoverContent>
            </Popover>
          </div>
          <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
            {perPeriod.map((p) => (
              <div
                key={p.kind}
                className='flex flex-col items-center justify-center gap-1 rounded-lg bg-muted/60 px-2 py-3 text-center'
              >
                <div className='text-xs text-muted-foreground sm:text-sm'>
                  {PERIOD_LABEL[p.kind].title}
                </div>
                <div
                  className={cn(
                    'text-lg font-bold tabular-nums',
                    profitClass(p.average)
                  )}
                >
                  {money(p.average)}
                </div>
                <div className='text-xs text-muted-foreground tabular-nums'>
                  {p.periods
                    ? `จาก ${p.periods.toLocaleString()} ${PERIOD_LABEL[p.kind].unit} · กำไร ${p.green.toLocaleString()} ${PERIOD_LABEL[p.kind].unit}`
                    : 'ยังไม่มีไม้ปิด'}
                </div>
                {p.periods > 0 && (
                  <div className='text-xs text-muted-foreground tabular-nums'>
                    ดีสุด{' '}
                    <span className={profitClass(p.best)}>{money(p.best)}</span>{' '}
                    · แย่สุด{' '}
                    <span className={profitClass(p.worst)}>
                      {money(p.worst)}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className='col-span-full space-y-2 pt-1'>
          <div className='flex items-center gap-1 text-sm font-medium'>
            ไม้ชนะตาม pip
            <Popover>
              <PopoverTrigger
                className='rounded-full text-muted-foreground hover:text-foreground'
                aria-label='ไม้ชนะตาม pip คืออะไร'
              >
                <Info className='size-4' />
              </PopoverTrigger>
              <PopoverContent className='w-64 text-sm'>
                จำนวนไม้ที่ปิดแล้วซึ่งราคาวิ่งไปทางที่ถูกอย่างน้อยเท่านี้ pip
                (จุดของ MT5, ทอง $1 = 100 pip) นับแบบสะสม เช่น ≥ 1,000
                รวมไม้ที่ได้ 2,500 ขึ้นไปด้วย % คิดจากไม้ที่ปิดแล้วทั้งหมด
              </PopoverContent>
            </Popover>
          </div>
          <div className='grid grid-cols-2 gap-3 sm:grid-cols-5'>
            {pipLevels.map((l) => (
              <div
                key={l.level}
                className='flex flex-col items-center justify-center gap-1 rounded-lg bg-muted/60 px-2 py-3 text-center'
              >
                <div className='text-xs text-muted-foreground sm:text-sm'>
                  ≥ {l.level.toLocaleString()} pip
                </div>
                <div className='text-lg font-bold tabular-nums'>
                  {l.count.toLocaleString()}
                  <span className='ms-1 text-sm font-normal text-muted-foreground'>
                    ไม้{l.pct === null ? '' : ` (${l.pct.toFixed(1)}%)`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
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
