/**
 * One drawn Buy scenario that walks through the 8 entry rules from Army's
 * Acme Traderist notes (pages 8-9). Prices are made-up units, not real gold
 * prices. The Sell side is the same picture turned upside down.
 */

export type Side = 'buy' | 'sell'

export type DrawnCandle = {
  open: number
  high: number
  low: number
  close: number
}

/** Bars 0..14, oldest first. Bar 4 is the reference candle. */
export const CANDLES: DrawnCandle[] = [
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
]

export const REF = 4
export const LEVELS = {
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
  /** SL choices, tight to wide */
  slStep8: 15.4,
  slWick: 13.8,
  slLow: 11.8,
  tp: 22.3,
}

/** Lowest and highest price drawn, used to flip the Sell side. */
export const PRICE_MIN = 8
export const PRICE_MAX = 24

/** Sell side: the same picture upside down. */
export function flipPrice(p: number): number {
  return PRICE_MIN + PRICE_MAX - p
}

export function flipCandle(c: DrawnCandle): DrawnCandle {
  return {
    open: flipPrice(c.open),
    high: flipPrice(c.low),
    low: flipPrice(c.high),
    close: flipPrice(c.close),
  }
}

export function candlesFor(side: Side): DrawnCandle[] {
  return side === 'buy' ? CANDLES : CANDLES.map(flipCandle)
}

export function priceFor(side: Side, p: number): number {
  return side === 'buy' ? p : flipPrice(p)
}

/** True ranges averaged, like ATR, over the bars drawn up to `idx`. */
export function drawnAtr(idx: number, period = 14): number {
  const from = Math.max(1, idx - period + 1)
  let sum = 0
  for (let i = from; i <= idx; i++) {
    const b = CANDLES[i]
    const prevClose = CANDLES[i - 1].close
    sum += Math.max(
      b.high - b.low,
      Math.abs(b.high - prevClose),
      Math.abs(b.low - prevClose)
    )
  }
  return sum / (idx - from + 1)
}
