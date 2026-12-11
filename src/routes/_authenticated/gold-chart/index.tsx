import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { GoldChart } from '@/features/gold-chart'
import { TIMEFRAMES } from '@/features/gold-chart/lib/candles'

const goldChartSearchSchema = z.object({
  /** Timeframe shown; default H4 */
  tf: z.enum(TIMEFRAMES).optional().catch(undefined),
  /** Run rule id from the statistics page: dots on its D1 bars + table filter */
  run: z.string().optional().catch(undefined),
  /** Bar to open (broker time, epoch seconds), e.g. a history card's */
  at: z.number().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/gold-chart/')({
  validateSearch: goldChartSearchSchema,
  component: GoldChart,
})
