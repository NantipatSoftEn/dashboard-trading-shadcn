import { type Position } from '../data/types'

export type TradeStats = {
  trades: number
  wins: number
  losses: number
  netProfit: number
  /** Percent of all closed trades with net profit > 0 */
  winRate: number | null
  /** Mean net profit of winning trades */
  avgProfit: number | null
  /** Mean net profit of losing trades (negative) */
  avgLoss: number | null
  lots: number
  /** Per-trade mean / sample stdev of net profit, not annualized */
  sharpe: number | null
  /** avgProfit / |avgLoss| */
  avgRrr: number | null
  /** Net profit per trade */
  expectancy: number | null
  /** Gross profit / |gross loss| */
  profitFactor: number | null
}

/** Statistics over closed trades, using net profit (after commission, swap, fee). */
export function computeTradeStats(positions: Position[]): TradeStats {
  const closed = positions.filter((p) => p.status === 'closed')
  const pnl = closed.map((p) => p.net_profit)
  const winning = pnl.filter((v) => v > 0)
  const losing = pnl.filter((v) => v < 0)

  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const grossProfit = sum(winning)
  const grossLoss = sum(losing)
  const netProfit = sum(pnl)
  const n = pnl.length

  const avgProfit = winning.length ? grossProfit / winning.length : null
  const avgLoss = losing.length ? grossLoss / losing.length : null
  const expectancy = n ? netProfit / n : null

  let sharpe: number | null = null
  if (n >= 2 && expectancy !== null) {
    const variance = sum(pnl.map((v) => (v - expectancy) ** 2)) / (n - 1)
    const sd = Math.sqrt(variance)
    sharpe = sd > 0 ? expectancy / sd : null
  }

  return {
    trades: n,
    wins: winning.length,
    losses: losing.length,
    netProfit,
    winRate: n ? (winning.length / n) * 100 : null,
    avgProfit,
    avgLoss,
    lots: sum(closed.map((p) => p.volume)),
    sharpe,
    avgRrr:
      avgProfit !== null && avgLoss !== null ? avgProfit / -avgLoss : null,
    expectancy,
    profitFactor: grossLoss < 0 ? grossProfit / -grossLoss : null,
  }
}
