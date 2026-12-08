import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { MarketHours } from '@/features/market-hours'

const marketHoursSearchSchema = z.object({
  /** Tab: 24h clock (default), timeline or one card per market */
  view: z.enum(['timeline', 'markets']).optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/market-hours/')({
  validateSearch: marketHoursSearchSchema,
  component: MarketHours,
})
