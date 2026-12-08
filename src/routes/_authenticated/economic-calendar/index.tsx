import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { EconomicCalendar } from '@/features/economic-calendar'

const economicCalendarSearchSchema = z.object({
  /** Monday of the week shown (Thai date, YYYY-MM-DD); default this week */
  week: z.string().optional().catch(undefined),
  /** Importance levels shown, e.g. "2,3" */
  imp: z.string().optional().catch(undefined),
  /** Currencies shown, e.g. "USD,EUR" */
  cur: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/economic-calendar/')({
  validateSearch: economicCalendarSearchSchema,
  component: EconomicCalendar,
})
