import z from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { LotCalculator } from '@/features/lot-calculator'

const positive = z.coerce.number().positive().optional().catch(undefined)

const lotCalculatorSearchSchema = z.object({
  /** Capital in $; left out = balance of the selected account */
  capital: positive,
  /** Points the capital is divided by (default 12500) */
  divisor: positive,
  /** Number of orders (default 5) */
  orders: z.coerce.number().int().min(1).max(100).optional().catch(undefined),
  /** Points price runs against the first order (default 12500) */
  drag: positive,
  /** Points between orders (default 2500) */
  gap: positive,
  /** Max drawdown the trader accepts, in % of capital (default 30) */
  dd: z.coerce.number().positive().max(100).optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/lot-calculator/')({
  validateSearch: lotCalculatorSearchSchema,
  component: LotCalculator,
})
