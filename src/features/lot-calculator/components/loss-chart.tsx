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
  /** Max drawdown in $ */
  ddLimit: number
  ddPct: number
}

const SAFE_COLOR = '#3b82f6'
const OVER_COLOR = '#dc2626'

/** Floating loss as price runs against the first order. */
export function LossChart({ steps, capital, ddLimit, ddPct }: LossChartProps) {
  const maxLoss = steps[steps.length - 1]?.loss ?? 0
  // Show the capital line only when the loss gets near it.
  const showCapital = capital > 0 && maxLoss >= capital * 0.5
  const showLimit = ddLimit > 0
  const yMax = Math.max(
    maxLoss,
    showCapital ? capital : 0,
    showLimit ? ddLimit * 1.1 : 0
  )
  // The area's box runs from maxLoss (top) down to 0, so the colour switches
  // where the drawdown limit sits inside it.
  const split =
    showLimit && maxLoss > ddLimit ? (maxLoss - ddLimit) / maxLoss : 0

  return (
    <ResponsiveContainer width='100%' height={260}>
      <AreaChart data={steps} margin={{ left: 8, right: 16, top: 8 }}>
        <defs>
          <linearGradient id='loss-stroke' x1='0' y1='0' x2='0' y2='1'>
            <stop offset={0} stopColor={OVER_COLOR} />
            <stop offset={split} stopColor={OVER_COLOR} />
            <stop offset={split} stopColor={SAFE_COLOR} />
            <stop offset={1} stopColor={SAFE_COLOR} />
          </linearGradient>
          <linearGradient id='loss-fill' x1='0' y1='0' x2='0' y2='1'>
            <stop offset={0} stopColor={OVER_COLOR} stopOpacity={0.3} />
            <stop offset={split} stopColor={OVER_COLOR} stopOpacity={0.3} />
            <stop offset={split} stopColor={SAFE_COLOR} stopOpacity={0.15} />
            <stop offset={1} stopColor={SAFE_COLOR} stopOpacity={0.15} />
          </linearGradient>
        </defs>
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
          domain={[0, yMax > 0 ? yMax : 'auto']}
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
        {showLimit && (
          <ReferenceLine
            y={ddLimit}
            stroke={OVER_COLOR}
            strokeDasharray='6 4'
            label={{
              value: `เพดาน DD ${ddPct}%`,
              position: 'insideBottomLeft',
              fontSize: 12,
              fill: OVER_COLOR,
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
                <div
                  className={`font-semibold tabular-nums ${p.loss > ddLimit && ddLimit > 0 ? 'text-red-600 dark:text-red-400' : ''}`}
                >
                  ขาดทุน {formatUsd(-p.loss)} ({p.lossPct.toFixed(1)}%)
                  {p.loss > ddLimit && ddLimit > 0 ? ' · เกินเพดาน DD' : ''}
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
          stroke='url(#loss-stroke)'
          strokeWidth={2}
          fill='url(#loss-fill)'
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
