import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { Exercise } from '@/features/exercise'

const exerciseSearchSchema = z.object({
  /** Month shown in the calendar, YYYY-MM; default this month */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/_authenticated/exercise/')({
  validateSearch: exerciseSearchSchema,
  component: Exercise,
})
