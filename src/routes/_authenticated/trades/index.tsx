import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Trades } from '@/features/trades'

const tradesSearchSchema = z.object({
  /** Tab: trade list (default), daily P&L calendar, advanced statistics, sessions or weekdays */
  view: z
    .enum(['calendar', 'advanced', 'sessions', 'weekdays'])
    .optional()
    .catch(undefined),
  /** Range of the advanced statistics and sessions tabs; missing = all time */
  range: z.enum(['30d', 'month', 'year']).optional().catch(undefined),
  /** Custom range of those tabs, Thai days 'YYYY-MM-DD' (inclusive); either one set overrides range */
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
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
  /** Pips filter 'win|loss|any:N', e.g. 'loss:1500' */
  pips: z
    .string()
    .regex(/^(win|loss|any):\d+(\.\d+)?$/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/_authenticated/trades/')({
  validateSearch: tradesSearchSchema,
  component: Trades,
})
