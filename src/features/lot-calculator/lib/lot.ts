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
  maxLossPct: 10,
  pointsPerDay: 500,
  targetPct: 10,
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
  /** Orders closed at a loss along the way */
  cuts?: Cut[]
}

/** Order `order` (0 = first) closed when price is `distance` points against the first order. */
export type Cut = { order: number; distance: number }

export type DragStep = {
  /** Points against the first order */
  distance: number
  /** Orders open at this distance */
  openOrders: number
  /** Lots open at this distance */
  openLots: number
  /** Floating loss in $ of the orders still open (positive number) */
  loss: number
  /** Loss already taken by cutting orders up to this distance, in $ */
  cutLoss: number
  /** Orders cut up to this distance */
  cutOrders: number
  /** Capital minus the cut loss and the floating loss */
  equity: number
  /** Floating loss as % of capital */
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
  /** Floating loss at the full drag */
  lossAtDrag: number
  /** Loss taken by cuts by the end of the drag */
  cutLossAtDrag: number
  /** Cuts that apply to these inputs, earliest first */
  cuts: Cut[]
  /**
   * Points against the first order where the floating loss first reaches
   * `ddLimit` (filled in by calculateLots when it is given one).
   */
  ddDistance: number | null
  /**
   * Points against the first order where the cut loss plus the floating loss
   * eats the whole capital, with every order not cut opened as price keeps
   * going (null when it never does).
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

/** Sort cuts, keep one per order, and drop any that the inputs make impossible. */
export function validCuts(
  cuts: Cut[] | undefined,
  orders: number,
  gap: number,
  openedOrders: number,
  distances: number[]
): Cut[] {
  if (!cuts?.length) return []
  const seen = new Set<number>()
  return [...cuts]
    .sort((a, b) => a.distance - b.distance || a.order - b.order)
    .filter((c) => {
      if (!Number.isInteger(c.order) || c.order < 0 || c.order >= orders)
        return false
      if (c.order >= openedOrders) return false
      if (c.distance < c.order * gap - 1e-9) return false
      if (!distances.some((d) => Math.abs(d - c.distance) < 1e-9)) return false
      if (seen.has(c.order)) return false
      seen.add(c.order)
      return true
    })
}

type Book = {
  lotPerOrder: number
  orders: number
  gap: number
  /** Cut distance per order (undefined = never cut) */
  cutAt: (number | undefined)[]
}

function makeBook(
  lotPerOrder: number,
  orders: number,
  gap: number,
  cuts: Cut[]
): Book {
  const cutAt: (number | undefined)[] = Array(orders).fill(undefined)
  for (const c of cuts) cutAt[c.order] = c.distance
  return { lotPerOrder, orders, gap, cutAt }
}

/** Cut and floating loss in $ at `distance`, opening at most `limit` orders. */
function bookAt(book: Book, distance: number, limit = book.orders) {
  const perPoint = book.lotPerOrder * USD_PER_POINT_PER_LOT
  let floating = 0
  let cut = 0
  let open = 0
  let cutOrders = 0
  for (let i = 0; i < Math.min(limit, book.orders); i++) {
    const openAt = i * book.gap
    if (openAt > distance + 1e-9) break
    const cutDistance = book.cutAt[i]
    if (cutDistance !== undefined && cutDistance <= distance + 1e-9) {
      cut += (cutDistance - openAt) * perPoint
      cutOrders++
    } else {
      floating += (distance - openAt) * perPoint
      open++
    }
  }
  return { floating, cut, open, cutOrders }
}

/**
 * First distance where `measure` reaches `target` $, with every order opened
 * every gap as price keeps going (null when it never does).
 */
function firstDistance(
  book: Book,
  target: number,
  measure: 'floating' | 'total'
): number | null {
  if (target <= 0 || book.lotPerOrder <= 0) return null
  const value = (d: number) => {
    const b = bookAt(book, d)
    return measure === 'floating' ? b.floating : b.floating + b.cut
  }
  // Between these points the loss grows in a straight line.
  const marks = new Set<number>([0])
  for (let i = 0; i < book.orders; i++) marks.add(i * book.gap)
  for (const c of book.cutAt) if (c !== undefined) marks.add(c)
  const sorted = [...marks].sort((a, b) => a - b)
  for (let k = 0; k < sorted.length; k++) {
    const start = sorted[k]
    const end = k + 1 < sorted.length ? sorted[k + 1] : Infinity
    const atStart = value(start)
    if (atStart >= target - 1e-9) return start
    const open = bookAt(book, start).open
    const slope = open * book.lotPerOrder * USD_PER_POINT_PER_LOT
    if (slope <= 0) continue
    const d = start + (target - atStart) / slope
    if (d < end - 1e-9) return d
  }
  return null
}

export type OrderState = {
  /** 0 = first order */
  order: number
  /** Points against the first order where this order opens */
  openAt: number
  /** Floating loss now, or the loss taken when it was cut, in $ */
  loss: number
  /** Distance it was cut at, or null while it is open */
  cutAt: number | null
}

/** Every order opened by `distance` (within the drag) and where it stands. */
export function ordersAt(
  result: LotResult,
  gap: number,
  distance: number
): OrderState[] {
  const perPoint = result.lotPerOrder * USD_PER_POINT_PER_LOT
  const g = Math.max(1, gap)
  const states: OrderState[] = []
  for (let i = 0; i < result.openedOrders; i++) {
    const openAt = i * g
    if (openAt > distance + 1e-9) break
    const cut = result.cuts.find((c) => c.order === i)
    const isCut = cut !== undefined && cut.distance <= distance + 1e-9
    states.push({
      order: i,
      openAt,
      loss: ((isCut ? cut.distance : distance) - openAt) * perPoint,
      cutAt: isCut ? cut.distance : null,
    })
  }
  return states
}

export function calculateLots(input: LotInputs, ddLimit = 0): LotResult {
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

  const cuts = validCuts(input.cuts, orders, gap, openedOrders, distances)
  const book = makeBook(lotPerOrder, orders, gap, cuts)

  const steps = distances.map((distance): DragStep => {
    const b = bookAt(book, distance, openedOrders)
    return {
      distance,
      openOrders: b.open,
      openLots: b.open * lotPerOrder,
      loss: b.floating,
      cutLoss: b.cut,
      cutOrders: b.cutOrders,
      equity: capital - b.cut - b.floating,
      lossPct: capital > 0 ? (b.floating / capital) * 100 : 0,
    }
  })
  const last = steps[steps.length - 1]

  return {
    totalLot,
    lotPerOrder,
    openedOrders,
    skippedOrders: orders - openedOrders,
    steps,
    lossAtDrag: last.loss,
    cutLossAtDrag: last.cutLoss,
    cuts,
    ddDistance: firstDistance(book, ddLimit, 'floating'),
    wipeoutDistance: firstDistance(book, capital, 'total'),
  }
}

export type TargetEstimate = {
  /** Profit per trading day in $ */
  perDay: number
  /** perDay as % of capital */
  perDayPct: number
  /** Target in $: targetPct of capital plus the loss taken by cuts */
  target: number
  /** Trading days needed, rounded up (null when perDay is not above 0) */
  tradingDays: number | null
  /** Date the target is reached, counting Mon–Fri from `start` */
  reachDate: Date | null
  /** Calendar days from `start` to reachDate, both counted */
  calendarDays: number | null
}

/** The date of the `days`-th Mon–Fri day counting from `start` (UTC date parts). */
function addTradingDays(start: Date, days: number) {
  const d = new Date(start)
  let counted = 0
  for (;;) {
    const wd = d.getUTCDay()
    if (wd !== 0 && wd !== 6) {
      counted++
      if (counted >= days) return d
    }
    d.setUTCDate(d.getUTCDate() + 1)
  }
}

/**
 * How many days it takes to make `targetPct` of capital back, earning
 * `pointsPerDay` with the whole lot. `start` is today's date (at 00:00 UTC),
 * counted as a trading day when it is Mon–Fri.
 */
export function estimateTarget({
  capital,
  totalLot,
  pointsPerDay,
  targetPct,
  cutLoss,
  start,
}: {
  capital: number
  totalLot: number
  pointsPerDay: number
  targetPct: number
  cutLoss: number
  start: Date
}): TargetEstimate {
  const perDay = Math.max(0, pointsPerDay) * totalLot * USD_PER_POINT_PER_LOT
  const target = (capital * targetPct) / 100 + cutLoss
  if (perDay <= 0 || target <= 0) {
    return {
      perDay,
      perDayPct: capital > 0 ? (perDay / capital) * 100 : 0,
      target,
      tradingDays: perDay > 0 ? 0 : null,
      reachDate: null,
      calendarDays: null,
    }
  }
  const tradingDays = Math.ceil(target / perDay - 1e-9)
  const reachDate = addTradingDays(start, tradingDays)
  const calendarDays =
    Math.round((reachDate.getTime() - start.getTime()) / 86_400_000) + 1
  return {
    perDay,
    perDayPct: capital > 0 ? (perDay / capital) * 100 : 0,
    target,
    tradingDays,
    reachDate,
    calendarDays,
  }
}

/** "1@5000,2@7500" (orders counted from 1) to cuts. */
export function parseCuts(text: string | undefined): Cut[] {
  if (!text) return []
  return text.split(',').flatMap((pair) => {
    const [o, d] = pair.split('@').map(Number)
    return Number.isInteger(o) && o >= 1 && Number.isFinite(d)
      ? [{ order: o - 1, distance: d }]
      : []
  })
}

/** Cuts to "1@5000,2@7500", or undefined when there are none. */
export function formatCuts(cuts: Cut[]): string | undefined {
  if (!cuts.length) return undefined
  return cuts.map((c) => `${c.order + 1}@${c.distance}`).join(',')
}
