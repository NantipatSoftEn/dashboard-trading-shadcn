import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  formatCurrency,
  formatDateTime,
  profitClass,
} from '@/features/trades/lib/format'
import { type BalanceHistory } from '../lib/advanced'
import { InfoLabel } from './info-label'

const axisDate = new Intl.DateTimeFormat('th-TH-u-ca-gregory', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'short',
})

type DrawdownChartProps = {
  history: BalanceHistory
  currency: string | null
}

/** Drawdown in percent below the running balance peak, after each closed trade. */
export function DrawdownChart({ history, currency }: DrawdownChartProps) {
  const data = history.points.map((p, i) => ({ ...p, i }))
  const pct = (v: number) => `${v.toFixed(2)}%`

  return (
    <Card className='gap-4'>
      <CardHeader className='flex flex-wrap items-baseline justify-between gap-2'>
        <CardTitle className='text-lg'>
          <InfoLabel
            label='Drawdown'
            info='ยอด Balance หลังปิดแต่ละไม้ ต่ำกว่าจุดสูงสุดก่อนหน้ากี่ % การฝาก/ถอนเงินถูกหักออก จึงไม่นับเป็น drawdown ไม่รวมไม้ที่ยังเปิดอยู่'
          />
        </CardTitle>
        <div className='text-sm text-muted-foreground'>
          Max Drawdown{' '}
          <span
            className={`font-semibold tabular-nums ${profitClass(history.maxDdPct)}`}
          >
            {pct(history.maxDdPct)}
          </span>{' '}
          <span className='tabular-nums'>
            ({formatCurrency(history.maxDdMoney, currency)})
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {data.length < 2 ? (
          <p className='py-10 text-center text-sm text-muted-foreground'>
            ยังไม่มีไม้ที่ปิดในช่วงนี้
          </p>
        ) : (
          <ResponsiveContainer width='100%' height={260}>
            <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.15} />
              <XAxis
                dataKey='i'
                type='number'
                domain={[0, data.length - 1]}
                tickFormatter={(i: number) =>
                  data[i] ? axisDate.format(new Date(data[i].time)) : ''
                }
                stroke='#888888'
                fontSize={12}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
              />
              <YAxis
                dataKey='ddPct'
                tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                domain={['dataMin', 0]}
                stroke='#888888'
                fontSize={12}
                tickLine={false}
                axisLine={false}
                width={48}
              />
              <Tooltip
                content={({ active, payload }) => {
                  const p = active && payload?.[0]?.payload
                  if (!p) return null
                  return (
                    <div className='rounded-md border bg-popover px-3 py-2 text-xs shadow-md'>
                      <div className='text-muted-foreground'>
                        {formatDateTime(p.time)}
                      </div>
                      <div className='font-semibold text-red-600 tabular-nums dark:text-red-400'>
                        {pct(p.ddPct)} ({formatCurrency(p.ddMoney, currency)})
                      </div>
                      <div className='tabular-nums'>
                        Balance {formatCurrency(p.balance, currency)}
                      </div>
                    </div>
                  )
                }}
              />
              <Area
                type='stepAfter'
                dataKey='ddPct'
                stroke='currentColor'
                className='text-red-500'
                fill='currentColor'
                fillOpacity={0.2}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
