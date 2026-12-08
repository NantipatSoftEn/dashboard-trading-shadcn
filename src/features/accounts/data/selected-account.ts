import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useTradingData } from '@/features/trades/data/queries'
import { pickAccount } from '../lib/account'

type SelectedAccountState = {
  login: number | null
  select: (login: number) => void
}

/** The MT5 account the dashboard shows, remembered in this browser. */
export const useSelectedAccountStore = create<SelectedAccountState>()(
  persist(
    (set) => ({
      login: null,
      select: (login) => set({ login }),
    }),
    { name: 'trading-selected-account' }
  )
)

/** Trading data plus the account being shown (null when there are no accounts). */
export function useSelectedAccount() {
  const data = useTradingData()
  const savedLogin = useSelectedAccountStore((s) => s.login)
  const account = pickAccount(data.accounts.data ?? [], savedLogin)
  return { ...data, account }
}
