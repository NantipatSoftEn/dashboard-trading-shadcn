import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { ProfitCalendar } from '@/features/calendar'

const calendarSearchSchema = z.object({
  /** 'YYYY-MM'; when missing the page opens on this month or the latest month with trades */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/_authenticated/calendar/')({
  validateSearch: calendarSearchSchema,
  component: ProfitCalendar,
})
