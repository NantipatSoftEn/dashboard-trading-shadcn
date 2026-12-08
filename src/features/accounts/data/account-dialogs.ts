import { create } from 'zustand'
import { type TradingAccount } from '@/features/trades/data/types'

type Dialog =
  | { type: 'add' }
  | { type: 'edit'; account: TradingAccount }
  | { type: 'delete'; account: TradingAccount }

type AccountDialogsState = {
  dialog: Dialog | null
  open: (dialog: Dialog) => void
  close: () => void
}

/** Which account dialog is open; the dialogs live once in the app layout. */
export const useAccountDialogs = create<AccountDialogsState>()((set) => ({
  dialog: null,
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
}))
