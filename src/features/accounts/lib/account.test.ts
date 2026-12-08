import { describe, expect, it } from 'vitest'
import { type TradingAccount } from '@/features/trades/data/types'
import { accountLabel, pickAccount, syncState, timeAgo } from './account'

function acct(overrides: Partial<TradingAccount> = {}): TradingAccount {
  return {
    login: 1001,
    server: 'Broker-Real',
    name: 'Somchai',
    company: 'Broker Ltd',
    currency: 'THB',
    leverage: 500,
    trade_mode: 2,
    balance: 1000,
    equity: 1000,
    last_synced_at: '2026-12-08T09:00:00Z',
    nickname: null,
    broker_tz: 'ny',
    has_password: true,
    sync_enabled: true,
    sync_error: null,
    last_attempt_at: null,
    ...overrides,
  }
}

const now = new Date('2026-12-08T09:10:00Z')

describe('accountLabel', () => {
  it('prefers the nickname, then the MT5 name, then the login', () => {
    expect(accountLabel(acct({ nickname: 'EA Gold' }))).toBe('EA Gold')
    expect(accountLabel(acct())).toBe('Somchai')
    expect(accountLabel(acct({ name: null }))).toBe('#1001')
  })
})

describe('pickAccount', () => {
  const a = acct({ login: 1 })
  const b = acct({ login: 2 })
  const archived = acct({ login: 3, sync_enabled: false })

  it('keeps the saved account, even when it no longer syncs', () => {
    expect(pickAccount([a, b, archived], 3)).toBe(archived)
  })
  it('falls back to the first syncing account', () => {
    expect(pickAccount([archived, b], 99)).toBe(b)
    expect(pickAccount([archived, b], null)).toBe(b)
  })
  it('returns null with no accounts', () => {
    expect(pickAccount([], 1)).toBeNull()
  })
})

describe('syncState', () => {
  it('reports each state in priority order', () => {
    expect(syncState(acct({ sync_enabled: false }), now).tone).toBe('off')
    expect(syncState(acct({ has_password: false }), now).text).toBe(
      'ต้องใส่รหัส investor'
    )
    expect(syncState(acct({ sync_error: 'รหัสผิด' }), now).text).toBe(
      'sync ไม่ผ่าน: รหัสผิด'
    )
    expect(syncState(acct({ last_synced_at: null }), now).tone).toBe('pending')
    expect(syncState(acct(), now)).toEqual({
      tone: 'ok',
      text: `sync ล่าสุด ${timeAgo('2026-12-08T09:00:00Z', now)}`,
    })
  })
})

describe('timeAgo', () => {
  it('says just now under a minute', () => {
    expect(timeAgo('2026-12-08T09:09:30Z', now)).toBe('เมื่อสักครู่')
  })
  it('uses minutes, hours, then days', () => {
    expect(timeAgo('2026-12-08T09:00:00Z', now)).toContain('10')
    expect(timeAgo('2026-12-08T06:10:00Z', now)).toContain('3')
    expect(timeAgo('2026-12-05T09:10:00Z', now)).toContain('3')
  })
})
