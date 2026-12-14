import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { GoldStats } from '@/features/gold-stats'

const goldStatsSearchSchema = z.object({
  /** Tab: run-then-reverse (default), day of week, H4 inside the day, D1 bars by weekday, PA reversal */
  tab: z.enum(['weekdays', 'h4', 'days', 'pa']).optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/gold-stats/')({
  validateSearch: goldStatsSearchSchema,
  component: GoldStats,
})
