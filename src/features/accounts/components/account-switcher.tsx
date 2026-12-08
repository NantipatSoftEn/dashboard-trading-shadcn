import {
  Archive,
  CandlestickChart,
  Check,
  ChevronsUpDown,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { type TradingAccount } from '@/features/trades/data/types'
import { useAccountDialogs } from '../data/account-dialogs'
import { useSetSyncEnabled } from '../data/mutations'
import {
  useSelectedAccount,
  useSelectedAccountStore,
} from '../data/selected-account'
import {
  type SyncState,
  accountLabel,
  accountMode,
  accountSubLabel,
  syncState,
} from '../lib/account'

const dotTone: Record<SyncState['tone'], string> = {
  ok: 'bg-emerald-500',
  error: 'bg-red-500',
  pending: 'bg-amber-400',
  off: 'bg-muted-foreground/40',
}

/** Sidebar header: pick which MT5 account the dashboard shows, and manage accounts. */
export function AccountSwitcher() {
  const { isMobile } = useSidebar()
  const { viewer, accounts, account } = useSelectedAccount()
  const select = useSelectedAccountStore((s) => s.select)
  const openDialog = useAccountDialogs((s) => s.open)
  const setSyncEnabled = useSetSyncEnabled()

  const list = accounts.data ?? []
  const active = list.filter((a) => a.sync_enabled)
  const archived = list.filter((a) => !a.sync_enabled)
  const state = account ? syncState(account) : null

  const title = account
    ? accountLabel(account)
    : viewer.data === true && accounts.isSuccess
      ? 'ยังไม่มีบัญชี'
      : 'MT5 Trading'
  const subtitle = account
    ? accountSubLabel(account)
    : viewer.data === true && accounts.isSuccess
      ? 'กดเพื่อเพิ่มบัญชี MT5'
      : 'Trade journal'

  const toggleSync = (a: TradingAccount) =>
    setSyncEnabled.mutate(
      { login: a.login, enabled: !a.sync_enabled },
      {
        onSuccess: () =>
          toast.success(
            a.sync_enabled
              ? `หยุด sync #${a.login} แล้ว ประวัติยังอยู่`
              : `เปิด sync #${a.login} อีกครั้งแล้ว`
          ),
      }
    )

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={viewer.data !== true}>
            <SidebarMenuButton
              size='lg'
              className='data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
            >
              <div className='relative flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground'>
                <CandlestickChart className='size-4' />
                {state && (
                  <span
                    className={cn(
                      'absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-sidebar',
                      dotTone[state.tone]
                    )}
                  />
                )}
              </div>
              <div className='grid flex-1 text-start text-sm leading-tight'>
                <span className='truncate font-semibold'>{title}</span>
                <span className='truncate text-xs'>{subtitle}</span>
              </div>
              <ChevronsUpDown className='ms-auto' />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className='w-(--radix-dropdown-menu-trigger-width) min-w-72 rounded-lg'
            align='start'
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={4}
          >
            <DropdownMenuLabel className='text-xs text-muted-foreground'>
              บัญชี MT5
            </DropdownMenuLabel>
            {active.map((a) => (
              <AccountItem
                key={a.login}
                account={a}
                selected={a.login === account?.login}
                onSelect={() => select(a.login)}
              />
            ))}
            {!active.length && (
              <p className='px-2 py-1.5 text-sm text-muted-foreground'>
                ยังไม่มีบัญชีที่ sync อยู่
              </p>
            )}
            {archived.length > 0 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className='gap-2 p-2'>
                  <Archive className='size-4 text-muted-foreground' />
                  หยุด sync แล้ว ({archived.length})
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className='min-w-64'>
                  {archived.map((a) => (
                    <AccountItem
                      key={a.login}
                      account={a}
                      selected={a.login === account?.login}
                      onSelect={() => select(a.login)}
                    />
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem
              className='gap-2 p-2'
              onSelect={() => openDialog({ type: 'add' })}
            >
              <div className='flex size-6 items-center justify-center rounded-md border bg-background'>
                <Plus className='size-4' />
              </div>
              <span className='font-medium'>เพิ่มบัญชี</span>
            </DropdownMenuItem>

            {account && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className='text-xs text-muted-foreground'>
                  บัญชีนี้ ({accountLabel(account)})
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onSelect={() => openDialog({ type: 'edit', account })}
                >
                  <Pencil /> แก้ไข / เปลี่ยนรหัส
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => toggleSync(account)}>
                  {account.sync_enabled ? (
                    <>
                      <Archive /> หยุด sync (เก็บประวัติไว้)
                    </>
                  ) : (
                    <>
                      <Play /> เปิด sync อีกครั้ง
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant='destructive'
                  onSelect={() => openDialog({ type: 'delete', account })}
                >
                  <Trash2 /> ลบถาวร...
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function AccountItem({
  account,
  selected,
  onSelect,
}: {
  account: TradingAccount
  selected: boolean
  onSelect: () => void
}) {
  const state = syncState(account)
  const mode = accountMode(account)
  return (
    <DropdownMenuItem className='items-start gap-2 p-2' onSelect={onSelect}>
      <span
        className={cn(
          'mt-1.5 size-2 shrink-0 rounded-full',
          dotTone[state.tone]
        )}
      />
      <div className='grid min-w-0 flex-1 gap-0.5'>
        <div className='flex items-center gap-1.5'>
          <span className='truncate font-medium'>{accountLabel(account)}</span>
          {mode && (
            <Badge
              variant={mode === 'Real' ? 'default' : 'secondary'}
              className='h-4 px-1 text-[10px]'
            >
              {mode}
            </Badge>
          )}
        </div>
        <span className='truncate text-xs text-muted-foreground'>
          {accountSubLabel(account)}
        </span>
        <span
          className={cn(
            'truncate text-xs',
            state.tone === 'error'
              ? 'text-destructive'
              : 'text-muted-foreground'
          )}
          title={state.text}
        >
          {state.text}
        </span>
      </div>
      {selected && <Check className='mt-1 size-4' />}
    </DropdownMenuItem>
  )
}
