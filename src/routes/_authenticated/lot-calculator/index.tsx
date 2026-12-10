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
  /** Max loss the trader accepts from cutting orders, in % of capital (default 10) */
  maxLoss: z.coerce.number().positive().max(100).optional().catch(undefined),
  /** Profit points per trading day for the target estimate (default 500) */
  ppd: positive,
  /** Profit target in % of capital (default 10) */
  target: positive,
  /** Cut orders as "order@distance" pairs, order counted from 1: "1@5000,2@7500" */
  cuts: z
    .string()
    .regex(/^\d+@\d+(\.\d+)?(,\d+@\d+(\.\d+)?)*$/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/_authenticated/lot-calculator/')({
  validateSearch: lotCalculatorSearchSchema,
  component: LotCalculator,
})
