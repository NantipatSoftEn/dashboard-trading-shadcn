import { toDayKey } from '@/features/calendar/lib/daily'
import { type Position } from '@/features/trades/data/types'
import { tradePoints } from '@/features/trades/lib/pips'

export { tradePoints }

/** A deposit (+) or withdrawal (-), or any other non-trade balance deal from MT5. */
export type CashFlow = { time: string; amount: number }

export type BalancePoint = {
  /** ISO time of the closed trade (or the range start) */
  time: string
  balance: number
  /** Distance below the running peak in money (0 or negative) */
  ddMoney: number
  /** Distance below the running peak in percent (0 or negative) */
  ddPct: number
}

export type BalanceHistory = {
  /** Balance before and after each closed trade, by position id */
  around: Map<number, { before: number; after: number }>
  points: BalancePoint[]
  /** Deepest drawdown in percent (0 or negative) */
  maxDdPct: number
  /** Deepest drawdown in money (0 or negative) */
  maxDdMoney: number
}

/**
 * Rebuild the balance after each closed trade.
 * The start balance is worked back from the account's current balance, so it holds even when
 * MT5 history does not reach the first deposit. Deposits and withdrawals move the balance
 * and the peak together, so they never show as drawdown or recovery.
 */
export function balanceHistory(
  allPositions: Position[],
  cashFlows: CashFlow[],
  currentBalance: number,
  /** Only trades closed at or after this instant (UTC ms) are charted; null = all */
  from: number | null = null,
  /** Stop charting at this instant (UTC ms, exclusive); null = up to now */
  to: number | null = null
): BalanceHistory {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  let balance =
    currentBalance -
    sum(allPositions.map((p) => p.net_profit)) -
    sum(cashFlows.map((c) => c.amount))

  type Event =
    | { t: number; kind: 'cash'; amount: number }
    | { t: number; kind: 'trade'; p: Position }
  const events: Event[] = [
    ...cashFlows.map(
      (c) =>
        ({ t: Date.parse(c.time), kind: 'cash', amount: c.amount }) as const
    ),
    ...allPositions
      .filter((p) => p.status === 'closed' && p.close_time)
      .map(
        (p) => ({ t: Date.parse(p.close_time!), kind: 'trade', p }) as const
      ),
  ].sort((a, b) => a.t - b.t || (a.kind === 'cash' ? -1 : 1))

  const around = new Map<number, { before: number; after: number }>()
  const points: BalancePoint[] = []
  let peak: number | null = null
  let maxDdPct = 0
  let maxDdMoney = 0

  for (const e of events) {
    if (to !== null && e.t >= to) break
    const inRange = from === null || e.t >= from
    if (inRange && peak === null) {
      peak = balance
      points.push({
        time: new Date(from ?? e.t).toISOString(),
        balance,
        ddMoney: 0,
        ddPct: 0,
      })
    }
    if (e.kind === 'cash') {
      balance += e.amount
      if (peak !== null) peak += e.amount
      continue
    }
    const before = balance
    balance += e.p.net_profit
    around.set(e.p.position_id, { before, after: balance })
    if (peak === null) continue
    peak = Math.max(peak, balance)
    const ddMoney = balance - peak
    const ddPct = peak > 0 ? (ddMoney / peak) * 100 : 0
    maxDdPct = Math.min(maxDdPct, ddPct)
    maxDdMoney = Math.min(maxDdMoney, ddMoney)
    points.push({ time: e.p.close_time!, balance, ddMoney, ddPct })
  }
  return { around, points, maxDdPct, maxDdMoney }
}

/** Error function (Abramowitz–Stegun 7.1.26, error < 1.5e-7). */
function erf(x: number) {
  const s = Math.sign(x)
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-a * a)
  return s * y
}

type Extreme = { value: number; time: string | null } | null

export type DailyDrawdown = {
  /** Thai day 'YYYY-MM-DD' of the close times */
  day: string
  /** Deepest fall below the day's running peak, in money (0 or negative) */
  money: number
  /** Same, in percent of that peak (0 or negative); null if the balance is unknown */
  pct: number | null
}

/**
 * Drawdown inside each Thai day from closed trades only (floating loss of open trades is
 * not in MT5 history). Each day starts at its opening balance as the peak; the balance then
 * moves by each trade's net profit in close order.
 */
export function dailyDrawdowns(
  closed: Position[],
  around: BalanceHistory['around']
): DailyDrawdown[] {
  const byDay = new Map<string, Position[]>()
  for (const p of closed) {
    if (!p.close_time) continue
    const key = toDayKey(p.close_time)
    const list = byDay.get(key) ?? []
    list.push(p)
    byDay.set(key, list)
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, ps]) => {
      ps.sort((a, b) => Date.parse(a.close_time!) - Date.parse(b.close_time!))
      const open = around.get(ps[0].position_id)?.before ?? null
      let cum = 0
      let peakCum = 0
      let money = 0
      let pct: number | null = open === null ? null : 0
      for (const p of ps) {
        cum += p.net_profit
        peakCum = Math.max(peakCum, cum)
        const dd = cum - peakCum
        money = Math.min(money, dd)
        if (pct !== null && open !== null) {
          const peak = open + peakCum
          pct = Math.min(pct, peak > 0 ? (dd / peak) * 100 : 0)
        }
      }
      return { day, money, pct }
    })
}

export type AdvancedStats = {
  trades: number
  wins: number
  losses: number
  points: number
  avgWinPoints: number | null
  avgWinMoney: number | null
  avgLossPoints: number | null
  avgLossMoney: number | null
  lots: number
  commissions: number
  longs: { won: number; total: number }
  shorts: { won: number; total: number }
  bestMoney: Extreme
  worstMoney: Extreme
  bestPoints: Extreme
  worstPoints: Extreme
  /** Mean time from open to close, ms */
  avgDurationMs: number | null
  profitFactor: number | null
  /** Sample standard deviation of net profit per trade */
  stdDev: number | null
  sharpe: number | null
  zScore: number | null
  /** Confidence (%) that wins and losses are not in random order */
  zProbability: number | null
  expectancyPoints: number | null
  expectancyMoney: number | null
  /** Arithmetic mean holding-period return per trade, % */
  ahpr: number | null
  /** Geometric mean holding-period return per trade, % */
  ghpr: number | null
  /** Mean of each trading day's drawdown (0 or negative); days without a dip count as 0 */
  avgDailyDdMoney: number | null
  avgDailyDdPct: number | null
  /** Deepest single-day drawdown */
  maxDailyDd: DailyDrawdown | null
  tradingDays: number
}

/** Myfxbook-style statistics over closed trades (net of commission, swap and fee). */
export function computeAdvancedStats(
  closed: Position[],
  around: BalanceHistory['around']
): AdvancedStats {
  const byClose = [...closed].sort(
    (a, b) => Date.parse(a.close_time ?? '') - Date.parse(b.close_time ?? '')
  )
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null)
  const n = byClose.length
  const pnl = byClose.map((p) => p.net_profit)
  const winners = byClose.filter((p) => p.net_profit > 0)
  const losers = byClose.filter((p) => p.net_profit < 0)
  const pts = (ps: Position[]) =>
    ps.map(tradePoints).filter((v): v is number => v !== null)

  const extreme = (
    value: (p: Position) => number | null,
    pick: (a: number, b: number) => boolean
  ): Extreme => {
    let best: Extreme = null
    for (const p of byClose) {
      const v = value(p)
      if (v === null) continue
      if (!best || pick(v, best.value)) best = { value: v, time: p.close_time }
    }
    return best
  }

  const side = (s: 'buy' | 'sell') => {
    const ps = byClose.filter((p) => p.side === s)
    return { won: ps.filter((p) => p.net_profit > 0).length, total: ps.length }
  }

  const durations = byClose
    .filter((p) => p.open_time && p.close_time)
    .map((p) => Date.parse(p.close_time!) - Date.parse(p.open_time!))

  const expectancyMoney = mean(pnl)
  let stdDev: number | null = null
  if (n >= 2 && expectancyMoney !== null) {
    stdDev = Math.sqrt(
      sum(pnl.map((v) => (v - expectancyMoney) ** 2)) / (n - 1)
    )
  }

  // Z-score: runs test on the order of wins and losses (break-even trades skipped)
  let zScore: number | null = null
  const seq = pnl.filter((v) => v !== 0).map((v) => v > 0)
  const w = seq.filter(Boolean).length
  const l = seq.length - w
  if (seq.length >= 3 && w > 0 && l > 0) {
    let runs = 1
    for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1]) runs++
    const N = seq.length
    const P = 2 * w * l
    const denom = Math.sqrt((P * (P - N)) / (N - 1))
    zScore = denom > 0 ? (N * (runs - 0.5) - P) / denom : null
  }

  const hprs = byClose
    .map((p) => around.get(p.position_id))
    .filter((b): b is { before: number; after: number } => !!b && b.before > 0)
    .map((b) => b.after / b.before)
  const ahpr = hprs.length ? (sum(hprs) / hprs.length - 1) * 100 : null
  const ghpr =
    hprs.length && hprs.every((h) => h > 0)
      ? (Math.exp(sum(hprs.map(Math.log)) / hprs.length) - 1) * 100
      : null

  const grossProfit = sum(winners.map((p) => p.net_profit))
  const grossLoss = sum(losers.map((p) => p.net_profit))
  const allPts = pts(byClose)
  const daily = dailyDrawdowns(byClose, around)
  const dailyPct = daily
    .map((d) => d.pct)
    .filter((v): v is number => v !== null)
  let maxDailyDd: DailyDrawdown | null = null
  for (const d of daily)
    if (!maxDailyDd || d.money < maxDailyDd.money) maxDailyDd = d

  return {
    trades: n,
    wins: winners.length,
    losses: losers.length,
    points: sum(allPts),
    avgWinPoints: mean(pts(winners)),
    avgWinMoney: mean(winners.map((p) => p.net_profit)),
    avgLossPoints: mean(pts(losers)),
    avgLossMoney: mean(losers.map((p) => p.net_profit)),
    lots: sum(byClose.map((p) => p.volume)),
    commissions: sum(byClose.map((p) => p.commission)),
    longs: side('buy'),
    shorts: side('sell'),
    bestMoney: extreme(
      (p) => p.net_profit,
      (a, b) => a > b
    ),
    worstMoney: extreme(
      (p) => p.net_profit,
      (a, b) => a < b
    ),
    bestPoints: extreme(tradePoints, (a, b) => a > b),
    worstPoints: extreme(tradePoints, (a, b) => a < b),
    avgDurationMs: mean(durations),
    profitFactor: grossLoss < 0 ? grossProfit / -grossLoss : null,
    stdDev,
    sharpe:
      stdDev && expectancyMoney !== null ? expectancyMoney / stdDev : null,
    zScore,
    zProbability:
      zScore === null ? null : erf(Math.abs(zScore) / Math.SQRT2) * 100,
    expectancyPoints: allPts.length ? sum(allPts) / allPts.length : null,
    expectancyMoney,
    ahpr,
    ghpr,
    avgDailyDdMoney: mean(daily.map((d) => d.money)),
    avgDailyDdPct: mean(dailyPct),
    maxDailyDd,
    tradingDays: daily.length,
  }
}
