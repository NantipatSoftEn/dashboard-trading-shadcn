/** One row of the `trading.positions` view: a whole trade built from MT5 deals. */
export type Position = {
  account_login: number
  position_id: number
  symbol: string | null
  side: 'buy' | 'sell'
  open_time: string | null
  close_time: string | null
  volume: number
  open_price: number | null
  close_price: number | null
  sl: number | null
  tp: number | null
  profit: number
  commission: number
  swap: number
  fee: number
  net_profit: number
  status: 'closed' | 'partial' | 'open'
  planned_rr: number | null
  r_multiple: number | null
  magic: number | null
  comment: string | null
  deal_count: number
  /** Price decimals of the symbol (from MT5), null if unknown */
  digits: number | null
}

/** One row of `trading.accounts`. */
export type TradingAccount = {
  login: number
  server: string
  name: string | null
  company: string | null
  currency: string | null
  leverage: number | null
  trade_mode: number | null
  balance: number | null
  equity: number | null
  last_synced_at: string | null
}
