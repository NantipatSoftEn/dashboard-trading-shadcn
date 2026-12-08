import { useQuery } from '@tanstack/react-query'
import { tradingDb } from '@/lib/supabase'
import { type CashFlow } from '@/features/analytics/lib/advanced'
import { type Position, type TradingAccount } from './types'

const PAGE_SIZE = 1000

type PostgrestLikeError = { code?: string; message: string }

/** Turn Supabase errors into a message that says what to fix. */
export function describeTradingError(error: unknown): string {
  const err = error as PostgrestLikeError
  if (err?.code === 'PGRST106' || /schema must be one of/i.test(err?.message)) {
    return 'Supabase ยังไม่เปิดให้เข้าถึง schema "trading" — เพิ่ม trading ใน Exposed schemas ของ Data API settings'
  }
  if (err?.code === '42501') {
    return 'บัญชีนี้ไม่มีสิทธิ์อ่านข้อมูลเทรด'
  }
  return err?.message ?? 'โหลดข้อมูลไม่สำเร็จ'
}

const toNum = (v: unknown) => (v === null || v === undefined ? null : Number(v))

function normalizePosition(row: Record<string, unknown>): Position {
  return {
    ...(row as unknown as Position),
    account_login: Number(row.account_login),
    position_id: Number(row.position_id),
    volume: Number(row.volume ?? 0),
    open_price: toNum(row.open_price),
    close_price: toNum(row.close_price),
    sl: toNum(row.sl),
    tp: toNum(row.tp),
    profit: Number(row.profit ?? 0),
    commission: Number(row.commission ?? 0),
    swap: Number(row.swap ?? 0),
    fee: Number(row.fee ?? 0),
    net_profit: Number(row.net_profit ?? 0),
    planned_rr: toNum(row.planned_rr),
    r_multiple: toNum(row.r_multiple),
    digits: toNum(row.digits),
  }
}

async function fetchPositions(): Promise<Position[]> {
  const rows: Position[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await tradingDb
      .from('positions')
      .select('*')
      .order('close_time', { ascending: false, nullsFirst: true })
      .order('open_time', { ascending: false })
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...data.map(normalizePosition))
    if (data.length < PAGE_SIZE) break
  }
  return rows
}

async function fetchAccounts(): Promise<TradingAccount[]> {
  const { data, error } = await tradingDb
    .from('accounts')
    .select(
      'login, server, name, company, currency, leverage, trade_mode, balance, equity, last_synced_at, nickname, broker_tz, password_enc, sync_enabled, sync_error, last_attempt_at'
    )
    .order('login')
  if (error) throw error
  return data.map(({ password_enc, ...row }) => ({
    ...(row as Omit<TradingAccount, 'has_password'>),
    has_password: !!password_enc,
    balance: toNum(row.balance),
    equity: toNum(row.equity),
  }))
}

/** True when the signed-in user is listed in trading.viewers. */
async function fetchIsViewer(): Promise<boolean> {
  const { data, error } = await tradingDb
    .from('viewers')
    .select('user_id')
    .limit(1)
  if (error) throw error
  return data.length > 0
}

export function useTradingData() {
  const viewer = useQuery({
    queryKey: ['trading', 'viewer'],
    queryFn: fetchIsViewer,
  })
  const accounts = useQuery({
    queryKey: ['trading', 'accounts'],
    queryFn: fetchAccounts,
    enabled: viewer.data === true,
  })
  const positions = useQuery({
    queryKey: ['trading', 'positions'],
    queryFn: fetchPositions,
    enabled: viewer.data === true,
  })
  return { viewer, accounts, positions }
}

/** Deposits, withdrawals and other non-trade balance deals of one account. */
async function fetchCashFlows(login: number): Promise<CashFlow[]> {
  const rows: CashFlow[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await tradingDb
      .from('deals')
      .select('time_utc, profit, commission, swap, fee')
      .eq('account_login', login)
      .not('type', 'in', '(0,1)')
      .order('time_utc')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(
      ...data.map((r) => ({
        time: r.time_utc as string,
        amount:
          Number(r.profit ?? 0) +
          Number(r.commission ?? 0) +
          Number(r.swap ?? 0) +
          Number(r.fee ?? 0),
      }))
    )
    if (data.length < PAGE_SIZE) break
  }
  return rows
}

export function useCashFlows(login: number) {
  return useQuery({
    queryKey: ['trading', 'cash-flows', login],
    queryFn: () => fetchCashFlows(login),
  })
}
