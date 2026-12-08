import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Trades } from '@/features/trades'

const tradesSearchSchema = z.object({
  /** Tab: trade list (default) or the daily P&L calendar */
  view: z.enum(['calendar']).optional().catch(undefined),
  /** Calendar month 'YYYY-MM'; when missing it opens on this month or the latest month with trades */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
  page: z.number().optional().catch(1),
  pageSize: z.number().optional().catch(20),
  filter: z.string().optional().catch(''),
  symbol: z.array(z.string()).optional().catch([]),
  side: z
    .array(z.enum(['buy', 'sell']))
    .optional()
    .catch([]),
  status: z
    .array(z.enum(['closed', 'partial', 'open']))
    .optional()
    .catch([]),
})

export const Route = createFileRoute('/_authenticated/trades/')({
  validateSearch: tradesSearchSchema,
  component: Trades,
})
