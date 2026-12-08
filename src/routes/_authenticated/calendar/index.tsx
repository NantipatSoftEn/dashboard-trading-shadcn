import z from 'zod'
import { createFileRoute, redirect } from '@tanstack/react-router'

const calendarSearchSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
})

/** The calendar now lives in a tab of the trade history page. */
export const Route = createFileRoute('/_authenticated/calendar/')({
  validateSearch: calendarSearchSchema,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/trades',
      search: { view: 'calendar', month: search.month },
      replace: true,
    })
  },
})
