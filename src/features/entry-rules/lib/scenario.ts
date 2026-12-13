/**
 * Drawn Buy scenarios that walk through the 8 entry rules from Army's
 * Acme Traderist notes (pages 8-9). Prices are made-up units, not real gold
 * prices. The Sell side is the same picture turned upside down.
 *
 * Two examples (agreed with Army 2026-12-13):
 * - 'red' (default): a down leg first. The reference is the red candle with
 *   the longest body; its top (open) T is the important resistance that
 *   rule 6 pushes up into and closes above. The PA of rule 5 is a long
 *   red + long green pair; the green open P is the new support that the
 *   rule 7 pullback must not reach.
 * - 'green': the first drawing (2026-12-10), the last big green candle before
 *   the pullback; rule 6 hits its bottom (open) S.
 */

export type Side = 'buy' | 'sell'
export type ExampleId = 'red' | 'green'

export type DrawnCandle = {
  open: number
  high: number
  low: number
  close: number
}

export type LineKey =
  | 'S'
  | 'T'
  | 'B'
  | 'W'
  | 'R'
  | 'S2'
  | 'P'
  | 'entry'
  | 'limit'
  | 'slP'
  | 'tpR'
  | 'altW'
  | 'altL'
  | 'slStep8'
  | 'slWick'
  | 'slLow'
  | 'tp'

export type Levels = Partial<Record<LineKey, number>> & {
  L: number
  S2: number
}

export type Scenario = {
  id: ExampleId
  /** Bars oldest first */
  candles: DrawnCandle[]
  /** Index of the reference candle */
  ref: number
  levels: Levels
  /** Bar each line starts from */
  lineFrom: Partial<Record<LineKey, number>>
  /** Lowest and highest price drawn, used to scale and to flip the Sell side */
  priceMin: number
  priceMax: number
}

/** Example 1: down leg, red reference with the longest body. Bars 0..15. */
export const RED: Scenario = {
  id: 'red',
  candles: [
    { open: 27, high: 28, low: 26.2, close: 26.6 }, // 0
    { open: 26.6, high: 27.4, low: 25.8, close: 27 }, // 1
    { open: 27, high: 27.3, low: 23.2, close: 23.6 }, // 2 older big red: R = its open
    { open: 23.6, high: 24.5, low: 22.8, close: 24.1 }, // 3
    { open: 24.1, high: 24.4, low: 22.6, close: 23 }, // 4
    { open: 23, high: 23.3, low: 16.3, close: 17 }, // 5 reference: T = 23, B = 17, W = 16.3
    { open: 17, high: 17.5, low: 16.4, close: 16.6 }, // 6 step 1: closes under B
    { open: 16.6, high: 16.8, low: 15.2, close: 15.5 }, // 7 step 2: trades under W
    { open: 15.5, high: 15.7, low: 12.4, close: 12.6 }, // 8 step 3: long red, the Low L = 12.4
    { open: 12.6, high: 16, low: 12.5, close: 15.8 }, // 9 step 5: long green engulfs it, P = its open
    { open: 15.8, high: 18.6, low: 15.6, close: 18.3 }, // 10
    { open: 18.3, high: 21, low: 18, close: 20.7 }, // 11
    { open: 20.7, high: 23.8, low: 20.4, close: 23.5 }, // 12 step 6: hits T and closes above
    { open: 23.5, high: 23.7, low: 19.6, close: 20 }, // 13 step 7: pulls back
    { open: 20, high: 20.4, low: 18.6, close: 18.8 }, // 14 step 7: still above P
    { open: 18.8, high: 21.6, low: 18, close: 21.3 }, // 15 step 8: closes back up -> Buy Limit at its low
    { open: 21.3, high: 21.8, low: 17.9, close: 21 }, // 16 comes back down and fills the limit
  ],
  ref: 5,
  levels: {
    /** ต้านสำคัญ: top (open) of the red reference candle */
    T: 23,
    /** รับ: bottom (close) of the red reference candle */
    B: 17,
    /** ไส้ล่าง of the reference candle */
    W: 16.3,
    /** ต้านถัดไป: open of the previous big red candle */
    R: 27,
    /** อีกรับ: an older support below, off the picture */
    S2: 11,
    L: 12.4,
    /** แนวรับใหม่: open of the long green PA candle */
    P: 12.6,
    /** Buy Limit at the low of the step-8 bar; SL = P, TP = R, no buffer */
    limit: 18,
    slP: 12.6,
    tpR: 27,
    altW: 16.3,
    altL: 12.4,
  },
  lineFrom: {
    T: 5,
    B: 5,
    W: 5,
    R: 2,
    S2: 0,
    P: 9,
    limit: 15,
    slP: 9,
    tpR: 2,
    altW: 13,
    altL: 13,
  },
  priceMin: 10,
  priceMax: 29,
}

/** Example 2: the first drawing, big green reference. Bars 0..14. */
export const GREEN: Scenario = {
  id: 'green',
  candles: [
    { open: 9, high: 13, low: 8.5, close: 12.5 }, // 0 older big green: S2 = its open
    { open: 12.5, high: 13.5, low: 11.8, close: 12.2 }, // 1
    { open: 12.2, high: 15, low: 12, close: 14.6 }, // 2
    { open: 14.6, high: 15.9, low: 14.2, close: 15.5 }, // 3
    { open: 15.5, high: 23, low: 14, close: 22.5 }, // 4 reference: S = 15.5, W = 14, R = 22.5
    { open: 22.5, high: 23.2, low: 19, close: 19.5 }, // 5
    { open: 19.5, high: 20, low: 16.6, close: 17 }, // 6
    { open: 17, high: 17.4, low: 14.8, close: 15 }, // 7 step 1: closes under S
    { open: 15, high: 15.3, low: 13.3, close: 13.6 }, // 8 step 2: trades under W
    { open: 13.6, high: 13.9, low: 12, close: 12.8 }, // 9 step 3: the Low L = 12
    { open: 12.8, high: 13.4, low: 12.3, close: 13.1 }, // 10 higher low: L confirmed (step 4 holds)
    { open: 13.1, high: 14.9, low: 12.9, close: 14.7 }, // 11 step 5: body past previous wick
    { open: 14.7, high: 16.8, low: 14.5, close: 16.3 }, // 12 step 6: hits S and closes above
    { open: 16.3, high: 18.6, low: 16.1, close: 17.2 }, // 13 step 7: lifts, R not reached
    { open: 17, high: 17.5, low: 15.7, close: 17.3 }, // 14 step 8: dips to S, leaves a wick -> Buy
  ],
  ref: 4,
  levels: {
    /** แนวรับ: open of the reference candle */
    S: 15.5,
    /** ไส้: low of the reference candle */
    W: 14,
    /** ต้านถัดไป: close of the reference candle */
    R: 22.5,
    /** อีกรับ: open of the older big green candle under W */
    S2: 9,
    /** The Low made in step 3 */
    L: 12,
    entry: 17.3,
    slStep8: 15.4,
    slWick: 13.8,
    slLow: 11.8,
    tp: 22.3,
  },
  lineFrom: {
    S: 4,
    W: 4,
    R: 4,
    S2: 0,
    entry: 14,
    slStep8: 12,
    slWick: 12,
    slLow: 12,
    tp: 12,
  },
  priceMin: 8,
  priceMax: 24,
}

export const SCENARIOS: Record<ExampleId, Scenario> = { red: RED, green: GREEN }

/** Sell side: the same picture upside down. */
export function flipPrice(sc: Scenario, p: number): number {
  return sc.priceMin + sc.priceMax - p
}

export function flipCandle(sc: Scenario, c: DrawnCandle): DrawnCandle {
  return {
    open: flipPrice(sc, c.open),
    high: flipPrice(sc, c.low),
    low: flipPrice(sc, c.high),
    close: flipPrice(sc, c.close),
  }
}

export function candlesFor(sc: Scenario, side: Side): DrawnCandle[] {
  return side === 'buy' ? sc.candles : sc.candles.map((c) => flipCandle(sc, c))
}

export function priceFor(sc: Scenario, side: Side, p: number): number {
  return side === 'buy' ? p : flipPrice(sc, p)
}

/** True ranges averaged, like ATR, over the bars drawn up to `idx`. */
export function drawnAtr(
  candles: DrawnCandle[],
  idx: number,
  period = 14
): number {
  const from = Math.max(1, idx - period + 1)
  let sum = 0
  for (let i = from; i <= idx; i++) {
    const b = candles[i]
    const prevClose = candles[i - 1].close
    sum += Math.max(
      b.high - b.low,
      Math.abs(b.high - prevClose),
      Math.abs(b.low - prevClose)
    )
  }
  return sum / (idx - from + 1)
}
