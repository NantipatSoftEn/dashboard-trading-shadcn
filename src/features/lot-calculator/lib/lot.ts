/** Gold (XAUUSD): 1 lot moving 1 MT5 point is worth $1. */
export const USD_PER_POINT_PER_LOT = 1

/** Smallest lot step MT5 accepts for gold. */
export const LOT_STEP = 0.01

export const DEFAULTS = {
  divisor: 12500,
  orders: 5,
  drag: 12500,
  gap: 2500,
  maxDrawdownPct: 30,
} as const

/** A step at or above this share of the drawdown limit is shown as a warning. */
export const DRAWDOWN_WARN_RATIO = 0.8

export type DrawdownLevel = 'ok' | 'near' | 'over'

/** Where a loss sits against the drawdown limit (both in $). */
export function drawdownLevel(loss: number, limit: number): DrawdownLevel {
  if (limit <= 0) return 'ok'
  if (loss > limit + 1e-9) return 'over'
  if (loss >= limit * DRAWDOWN_WARN_RATIO - 1e-9 && loss > 0) return 'near'
  return 'ok'
}

export type LotInputs = {
  /** Account money in $ */
  capital: number
  /** Points the capital is divided by */
  divisor: number
  /** Orders to open, all with the same lot */
  orders: number
  /** How far price runs against the first order, in points */
  drag: number
  /** Points between one order and the next */
  gap: number
}

export type DragStep = {
  /** Points against the first order */
  distance: number
  /** Orders open at this distance */
  openOrders: number
  /** Lots open at this distance */
  openLots: number
  /** Floating loss in $ (positive number) */
  loss: number
  /** Capital minus the floating loss */
  equity: number
  /** Loss as % of capital */
  lossPct: number
}

export type LotResult = {
  /** capital ÷ divisor, rounded down to 0.01 */
  totalLot: number
  /** totalLot ÷ orders, rounded down to 0.01 */
  lotPerOrder: number
  /** Orders that open before price has run `drag` points */
  openedOrders: number
  /** Orders that never open because the drag is too short */
  skippedOrders: number
  /** One row per gap, plus the drag distance itself */
  steps: DragStep[]
  /** Loss at the full drag */
  lossAtDrag: number
  /**
   * Points against the first order where the loss eats the whole capital,
   * with every order opened as price keeps going (null when no lot is open).
   */
  wipeoutDistance: number | null
}

/** Round down to the 0.01 lot step, ignoring float noise like 0.29999999. */
export function floorLot(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.floor(value / LOT_STEP + 1e-9) * LOT_STEP
}

/** Floating loss in $ after price runs `distance` points against the first order. */
export function lossAt(
  distance: number,
  lotPerOrder: number,
  orders: number,
  gap: number
) {
  let points = 0
  for (let i = 0; i < orders; i++) {
    const openAt = i * gap
    if (openAt > distance) break
    points += distance - openAt
  }
  return points * lotPerOrder * USD_PER_POINT_PER_LOT
}

/** Orders opened by the time price is `distance` points against the first. */
function ordersOpenAt(distance: number, orders: number, gap: number) {
  return Math.min(orders, Math.floor(distance / gap + 1e-9) + 1)
}

/**
 * Points against the first order where the loss reaches `target` $, with every
 * order opened every `gap` as price keeps going (null when it never does).
 */
export function distanceForLoss(
  target: number,
  lotPerOrder: number,
  orders: number,
  gap: number
): number | null {
  const perPoint = lotPerOrder * USD_PER_POINT_PER_LOT
  if (perPoint <= 0 || target <= 0) return null
  // The loss grows in straight lines between order openings.
  for (let k = 1; k <= orders; k++) {
    const start = (k - 1) * gap
    const end = k < orders ? k * gap : Infinity
    const lossStart = lossAt(start, lotPerOrder, orders, gap)
    const slope = k * perPoint
    const d = start + (target - lossStart) / slope
    if (d <= end) return d
  }
  return null
}

export function calculateLots(input: LotInputs): LotResult {
  const capital = Math.max(0, input.capital)
  const divisor = Math.max(1, input.divisor)
  const orders = Math.max(1, Math.floor(input.orders))
  const drag = Math.max(0, input.drag)
  const gap = Math.max(1, input.gap)

  const totalLot = floorLot(capital / divisor / USD_PER_POINT_PER_LOT)
  const lotPerOrder = floorLot(totalLot / orders)

  // An order placed exactly at the end of the drag never takes a loss,
  // so only orders that open before the drag ends count.
  const openedOrders =
    drag <= 0 ? 1 : Math.min(orders, Math.ceil(drag / gap - 1e-9))

  const distances: number[] = []
  for (let d = 0; d < drag - 1e-9; d += gap) distances.push(d)
  distances.push(drag)

  const steps = distances.map((distance): DragStep => {
    const open = Math.min(ordersOpenAt(distance, orders, gap), openedOrders)
    const loss = lossAt(distance, lotPerOrder, open, gap)
    return {
      distance,
      openOrders: open,
      openLots: open * lotPerOrder,
      loss,
      equity: capital - loss,
      lossPct: capital > 0 ? (loss / capital) * 100 : 0,
    }
  })

  return {
    totalLot,
    lotPerOrder,
    openedOrders,
    skippedOrders: orders - openedOrders,
    steps,
    lossAtDrag: steps[steps.length - 1].loss,
    wipeoutDistance: distanceForLoss(capital, lotPerOrder, orders, gap),
  }
}
