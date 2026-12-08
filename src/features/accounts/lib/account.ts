import { type TradingAccount } from '@/features/trades/data/types'

/** Nickname, else the MT5 account name, else the login. */
export function accountLabel(a: TradingAccount) {
  return a.nickname?.trim() || a.name?.trim() || `#${a.login}`
}

/** "#12345 · Exness" */
export function accountSubLabel(a: TradingAccount) {
  return [`#${a.login}`, a.company ?? a.server].filter(Boolean).join(' · ')
}

/** MT5 trade_mode: 0 demo, 1 contest, 2 real */
export function accountMode(a: TradingAccount) {
  if (a.trade_mode === 0) return 'Demo'
  if (a.trade_mode === 1) return 'Contest'
  if (a.trade_mode === 2) return 'Real'
  return null
}

export type SyncState = {
  tone: 'ok' | 'error' | 'pending' | 'off'
  text: string
}

const relative = new Intl.RelativeTimeFormat('th', { numeric: 'auto' })

/** "5 นาทีที่ผ่านมา" */
export function timeAgo(iso: string, now: Date = new Date()) {
  const seconds = (new Date(iso).getTime() - now.getTime()) / 1000
  const abs = Math.abs(seconds)
  if (abs < 60) return 'เมื่อสักครู่'
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour')
  return relative.format(Math.round(seconds / 86400), 'day')
}

/** What the switcher says about an account's sync. */
export function syncState(
  a: TradingAccount,
  now: Date = new Date()
): SyncState {
  if (!a.sync_enabled) return { tone: 'off', text: 'หยุด sync แล้ว' }
  if (!a.has_password) return { tone: 'error', text: 'ต้องใส่รหัส investor' }
  if (a.sync_error)
    return { tone: 'error', text: `sync ไม่ผ่าน: ${a.sync_error}` }
  if (!a.last_synced_at) return { tone: 'pending', text: 'รอ sync ครั้งแรก' }
  return { tone: 'ok', text: `sync ล่าสุด ${timeAgo(a.last_synced_at, now)}` }
}

/**
 * The account to show: the saved one if it still exists, else the first account
 * that is still syncing, else the first one.
 */
export function pickAccount(
  accounts: TradingAccount[],
  savedLogin: number | null
): TradingAccount | null {
  return (
    accounts.find((a) => a.login === savedLogin) ??
    accounts.find((a) => a.sync_enabled) ??
    accounts[0] ??
    null
  )
}
