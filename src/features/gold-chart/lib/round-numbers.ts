/**
 * Round-number price levels for /gold-chart (every $25, $50 or $100).
 * Pure functions, no React.
 */
export const ROUND_STEPS = [25, 50, 100] as const
export type RoundStep = (typeof ROUND_STEPS)[number]

export type RoundSettings = { show: boolean; step: RoundStep }

export const DEFAULT_ROUND_SETTINGS: RoundSettings = { show: false, step: 50 }

/** 0 = x00 (strongest), 1 = x50, 2 = other x25 levels */
export type RoundTier = 0 | 1 | 2

export type RoundLevel = { price: number; tier: RoundTier }

export function roundTier(price: number): RoundTier {
  const r = Math.round(price)
  if (r % 100 === 0) return 0
  if (r % 50 === 0) return 1
  return 2
}

/** Steps tried when the chosen one draws too many lines on screen */
const WIDER = [25, 50, 100, 250, 500, 1000, 2500, 5000]

/**
 * Levels between min and max. When more than `maxLines` would be drawn
 * (zoomed far out), the step widens so the chart stays readable.
 */
export function roundLevels(
  min: number,
  max: number,
  step: number,
  maxLines = 40
): { step: number; levels: RoundLevel[] } {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) {
    return { step, levels: [] }
  }
  let s = step
  for (const w of WIDER) {
    if (w < step) continue
    s = w
    if ((max - min) / w <= maxLines) break
  }
  const levels: RoundLevel[] = []
  for (let p = Math.ceil(min / s) * s; p <= max; p += s) {
    levels.push({ price: p, tier: roundTier(p) })
  }
  return { step: s, levels }
}
