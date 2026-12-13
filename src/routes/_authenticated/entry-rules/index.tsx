import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { EntryRules } from '@/features/entry-rules'

const entryRulesSearchSchema = z.object({
  /** Buy (default) or Sell side of the rules */
  side: z.enum(['sell']).optional().catch(undefined),
  /** Example 1 (red reference, default) or 2 (the first green drawing) */
  ex: z.enum(['green']).optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/entry-rules/')({
  validateSearch: entryRulesSearchSchema,
  component: EntryRules,
})
