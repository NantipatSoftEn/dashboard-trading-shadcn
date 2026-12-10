import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatLots } from '@/features/trades/lib/format'
import { formatPoints, formatUsd } from '../lib/format'
import { type DragStep } from '../lib/lot'

type LossChartProps = {
  steps: DragStep[]
  capital: number
}

/** Floating loss as price runs against the first order. */
export function LossChart({ steps, capital }: LossChartProps) {
  const maxLoss = steps[steps.length - 1]?.loss ?? 0
  // Show the capital line only when the loss gets near it.
  const showCapital = capital > 0 && maxLoss >= capital * 0.5

  return (
    <ResponsiveContainer width='100%' height={260}>
      <AreaChart data={steps} margin={{ left: 8, right: 16, top: 8 }}>
        <CartesianGrid vertical={false} strokeOpacity={0.15} />
        <XAxis
          dataKey='distance'
          type='number'
          domain={[0, 'dataMax']}
          ticks={steps.map((s) => s.distance)}
          tickFormatter={(v: number) => formatPoints(v)}
          stroke='#888888'
          fontSize={12}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          dataKey='loss'
          tickFormatter={(v: number) => `$${Math.round(v).toLocaleString()}`}
          domain={[0, showCapital ? Math.max(capital, maxLoss) : 'auto']}
          stroke='#888888'
          fontSize={12}
          tickLine={false}
          axisLine={false}
          width={64}
        />
        {showCapital && (
          <ReferenceLine
            y={capital}
            stroke='currentColor'
            className='text-muted-foreground'
            strokeDasharray='4 4'
            label={{
              value: 'ทุน',
              position: 'insideTopLeft',
              fontSize: 12,
              fill: '#888888',
            }}
          />
        )}
        <Tooltip
          content={({ active, payload }) => {
            const p = active && (payload?.[0]?.payload as DragStep | undefined)
            if (!p) return null
            return (
              <div className='rounded-md border bg-popover px-3 py-2 text-xs shadow-md'>
                <div className='text-muted-foreground'>
                  โดนลาก {formatPoints(p.distance)} จุด
                </div>
                <div className='font-semibold text-red-600 tabular-nums dark:text-red-400'>
                  ขาดทุน {formatUsd(-p.loss)} ({p.lossPct.toFixed(1)}%)
                </div>
                <div className='tabular-nums'>
                  {p.openOrders} ไม้ รวม {formatLots(p.openLots)} lot
                </div>
              </div>
            )
          }}
        />
        <Area
          type='linear'
          dataKey='loss'
          stroke='currentColor'
          className='text-red-500'
          fill='currentColor'
          fillOpacity={0.2}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
