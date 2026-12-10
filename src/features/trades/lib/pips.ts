import { type Position } from '../data/types'

/**
 * Price move of a trade in MT5 points (move ÷ the symbol's smallest price step), signed by direction.
 * Army calls these "pips": on gold (2 digits) 1500 = a $15 move.
 */
export function tradePoints(p: Position): number | null {
  if (p.open_price === null || p.close_price === null || p.digits === null)
    return null
  const move =
    p.side === 'buy'
      ? p.close_price - p.open_price
      : p.open_price - p.close_price
  return Math.round(move * 10 ** p.digits * 10) / 10
}

export type PipSide = 'win' | 'loss' | 'any'

export type PipFilter = { side: PipSide; min: number }

export const PIP_PRESETS = [1000, 1500, 2500, 3000, 5000, 7000]

/** Thresholds of the "ไม้ชนะตาม pip" row in Statistics */
export const PIP_WIN_LEVELS = [1000, 2500, 3000, 5000, 7000]

/** The filter as kept in the URL, e.g. "loss:1500" */
export function formatPipFilter(f: PipFilter): string {
  return `${f.side}:${f.min}`
}

export function parsePipFilter(raw: unknown): PipFilter | null {
  if (typeof raw !== 'string') return null
  const m = /^(win|loss|any):(\d+(?:\.\d+)?)$/.exec(raw)
  if (!m) return null
  return { side: m[1] as PipSide, min: Number(m[2]) }
}

/** A trade passes when its price moved at least `min` points the chosen way. Trades without a close price never pass. */
export function matchesPipFilter(p: Position, f: PipFilter): boolean {
  const pts = tradePoints(p)
  if (pts === null) return false
  if (f.side === 'win') return pts > 0 && pts >= f.min
  if (f.side === 'loss') return pts < 0 && -pts >= f.min
  return pts !== 0 && Math.abs(pts) >= f.min
}

export type PipWinLevel = {
  level: number
  /** Closed trades that moved at least `level` points in their favour */
  count: number
  /** Percent of all closed trades; null when there are none */
  pct: number | null
}

/** Cumulative counts: the 1000 level includes trades that reached 2500 and more. */
export function pipWinLevels(
  positions: Position[],
  levels: number[] = PIP_WIN_LEVELS
): PipWinLevel[] {
  const closed = positions.filter((p) => p.status === 'closed')
  const pts = closed.map(tradePoints).filter((v): v is number => v !== null)
  return levels.map((level) => {
    const count = pts.filter((v) => v >= level).length
    return {
      level,
      count,
      pct: closed.length ? (count / closed.length) * 100 : null,
    }
  })
}
