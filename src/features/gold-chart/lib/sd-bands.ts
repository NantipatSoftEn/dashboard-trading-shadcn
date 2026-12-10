/**
 * Moving average ± k standard deviations of the close (Bollinger-style) for
 * /gold-chart, and the bars that stretch past ±3 SD. Pure functions, no React.
 *
 * Mean = simple average of the last N closes (this bar included), SD = the
 * population standard deviation of the same N closes. With a normal
 * distribution ±1/±2/±3 SD hold 68.2/95.4/99.7% of the values; real prices
 * have fatter tails, which the table's "เกิน SD" column lets you count.
 */
import { type Candle } from './candles'

export const SD_BANDS = [1, 2, 3] as const
export type SdBand = (typeof SD_BANDS)[number]

/** Band a bar has to reach to count as overextended */
export const EXTREME_SD = 3

export type SdSettings = {
  show: boolean
  /** Number of closes in the mean and SD */
  length: number
  /** Which ±k×SD lines are drawn */
  bands: SdBand[]
}

export const DEFAULT_SD_SETTINGS: SdSettings = {
  show: false,
  length: 20,
  bands: [3],
}

export const SD_MIN_LENGTH = 2

export type SdPoint = { mean: number; sd: number }

/** One entry per bar; null until there are `length` closes. */
export function computeSdBands(
  bars: Candle[],
  length: number
): (SdPoint | null)[] {
  const n = Math.max(SD_MIN_LENGTH, Math.round(length))
  const out: (SdPoint | null)[] = []
  let sum = 0
  let sum2 = 0
  for (let i = 0; i < bars.length; i++) {
    const c = bars[i].close
    sum += c
    sum2 += c * c
    if (i >= n) {
      const old = bars[i - n].close
      sum -= old
      sum2 -= old * old
    }
    if (i < n - 1) {
      out.push(null)
      continue
    }
    const mean = sum / n
    const variance = sum2 / n - mean * mean
    out.push({ mean, sd: Math.sqrt(Math.max(0, variance)) })
  }
  return out
}

/** +1 = high above mean + 3 SD, -1 = low below mean - 3 SD, 0 = neither. */
type SdExtreme = -1 | 0 | 1

export function sdExtreme(
  bar: Candle,
  p: SdPoint | null,
  k: number = EXTREME_SD
): SdExtreme {
  if (!p || p.sd === 0) return 0
  const over = bar.high - (p.mean + k * p.sd)
  const under = p.mean - k * p.sd - bar.low
  if (over <= 0 && under <= 0) return 0
  // A bar through both sides counts on the side it went further
  return over >= under ? 1 : -1
}

export function sdExtremes(bars: Candle[], points: (SdPoint | null)[]) {
  return bars.map((b, i) => sdExtreme(b, points[i] ?? null))
}
