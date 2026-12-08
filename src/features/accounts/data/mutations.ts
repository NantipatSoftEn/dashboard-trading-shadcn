import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { tradingDb } from '@/lib/supabase'
import { describeTradingError } from '@/features/trades/data/queries'
import { encryptPassword } from '../lib/encrypt'

/** The PC's public key; null until mt5-sync (new version) has run once. */
export function useSyncKey(enabled = true) {
  return useQuery({
    queryKey: ['trading', 'sync-key'],
    enabled,
    queryFn: async () => {
      const { data, error } = await tradingDb
        .from('sync_keys')
        .select('public_key')
        .maybeSingle()
      if (error) throw error
      return (data?.public_key as string | undefined) ?? null
    },
  })
}

type AccountInput = {
  login: number
  server: string
  nickname: string
  broker_tz: string
  /** Empty when editing and the password stays the same */
  password: string
}

function describeAccountError(error: unknown): string {
  const code = (error as { code?: string })?.code
  if (code === '23505') return 'มีบัญชีเลขนี้อยู่แล้ว'
  return describeTradingError(error)
}

const showError = (error: Error) => toast.error(error.message)

function useInvalidateTrading() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['trading'] })
}

async function throwIf(promise: PromiseLike<{ error: unknown }>) {
  const { error } = await promise
  if (error) throw new Error(describeAccountError(error))
}

export function useSaveAccount(mode: 'add' | 'edit') {
  const invalidate = useInvalidateTrading()
  return useMutation({
    mutationFn: async ({
      input,
      publicKey,
    }: {
      input: AccountInput
      publicKey: string | null
    }) => {
      const row: Record<string, unknown> = {
        server: input.server.trim(),
        nickname: input.nickname.trim() || null,
        broker_tz: input.broker_tz.trim().toLowerCase(),
      }
      if (input.password) {
        if (!publicKey)
          throw new Error('ยังไม่มีกุญแจจากคอม ให้รัน mt5-sync ก่อน')
        row.password_enc = await encryptPassword(input.password, publicKey)
        row.sync_error = null
      }
      if (mode === 'add') {
        await throwIf(
          tradingDb.from('accounts').insert({ ...row, login: input.login })
        )
      } else {
        await throwIf(
          tradingDb.from('accounts').update(row).eq('login', input.login)
        )
      }
    },
    onSuccess: invalidate,
    onError: showError,
  })
}

export function useSetSyncEnabled() {
  const invalidate = useInvalidateTrading()
  return useMutation({
    mutationFn: ({ login, enabled }: { login: number; enabled: boolean }) =>
      throwIf(
        tradingDb
          .from('accounts')
          .update({ sync_enabled: enabled, sync_error: null })
          .eq('login', login)
      ),
    onSuccess: invalidate,
    onError: showError,
  })
}

export function useDeleteAccount() {
  const invalidate = useInvalidateTrading()
  return useMutation({
    mutationFn: (login: number) =>
      throwIf(tradingDb.from('accounts').delete().eq('login', login)),
    onSuccess: invalidate,
    onError: showError,
  })
}
