import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Trades } from '@/features/trades'

const tradesSearchSchema = z.object({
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
  account: z.array(z.string()).optional().catch([]),
})

export const Route = createFileRoute('/_authenticated/trades/')({
  validateSearch: tradesSearchSchema,
  component: Trades,
})
