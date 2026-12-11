/**
 * A run of bars summed up into one bigger bar: a week of D1 bars into W1, a day of H4
 * bars into D1. Used by the history cards (one card per group). Pure functions.
 */

/** One bar inside its group, at a fixed slot (weekday 0–4, H4 slot 0–5) */
export type SlotBar = {
  /** Index of the bar in the input series */
  index: number
  slot: number
  open: number
  high: number
  low: number
  close: number
}

export type Group = {
  /** Start of the group (Monday / day 00:00), broker time, epoch seconds */
  start: number
  /** Expected bars in a full group */
  slots: number
  /** Present bars, slot order */
  bars: SlotBar[]
  open: number
  high: number
  low: number
  close: number
  /** Slots holding the group's High / Low (ties go to the earlier slot) */
  highSlot: number
  lowSlot: number
  /** High/Low of slot 0, when present */
  firstHigh: number | null
  firstLow: number | null
  /** 1 up, -1 down, 0 flat: last close vs first open */
  dir: number
  /** High − Low in points */
  range: number
  /** (Close − Open) ÷ Open, % */
  changePct: number
  /** Every slot present */
  complete: boolean
}

export function summarizeGroup(
  start: number,
  bars: SlotBar[],
  slots: number,
  point: number
): Group {
  const first = bars[0]
  const last = bars[bars.length - 1]
  const high = Math.max(...bars.map((b) => b.high))
  const low = Math.min(...bars.map((b) => b.low))
  const head = first.slot === 0 ? first : null
  return {
    start,
    slots,
    bars,
    open: first.open,
    high,
    low,
    close: last.close,
    highSlot: bars.find((b) => b.high === high)!.slot,
    lowSlot: bars.find((b) => b.low === low)!.slot,
    firstHigh: head ? head.high : null,
    firstLow: head ? head.low : null,
    dir: last.close > first.open ? 1 : last.close < first.open ? -1 : 0,
    range: (high - low) / point,
    changePct: ((last.close - first.open) / first.open) * 100,
    complete: bars.length === slots,
  }
}
