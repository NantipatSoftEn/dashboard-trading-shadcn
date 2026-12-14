import { useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { AlertCircle, Loader2, Plus, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { useAccountDialogs } from '@/features/accounts/data/account-dialogs'
import { useSelectedAccount } from '@/features/accounts/data/selected-account'
import {
  accountLabel,
  accountSubLabel,
  syncState,
} from '@/features/accounts/lib/account'
import { AnalyticsView } from '@/features/analytics/components/analytics-view'
import { CalendarView } from '@/features/calendar/components/calendar-view'
import { TradesTable } from './components/trades-table'
import { describeTradingError } from './data/queries'
import { type Position, type TradingAccount } from './data/types'

const route = getRouteApi('/_authenticated/trades/')

export function Trades() {
  const { viewer, accounts, positions, account } = useSelectedAccount()
  const openDialog = useAccountDialogs((s) => s.open)
  const queryClient = useQueryClient()
  const error = viewer.error ?? accounts.error ?? positions.error
  const loading =
    viewer.isPending ||
    (viewer.data === true && (accounts.isPending || positions.isPending))
  const refreshing = accounts.isFetching || positions.isFetching
  const accountPositions =
    account && positions.data
      ? positions.data.filter((p) => p.account_login === account.login)
      : []

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-2'>
          <div>
            <h2 className='text-2xl font-bold tracking-tight'>
              ประวัติการเทรด
            </h2>
            <AccountLine account={account} />
          </div>
          <Button
            variant='outline'
            size='sm'
            disabled={refreshing || viewer.data !== true}
            onClick={() => {
              accounts.refetch()
              positions.refetch()
              queryClient.invalidateQueries({
                queryKey: ['trading', 'cash-flows'],
              })
            }}
          >
            <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
            โหลดใหม่
          </Button>
        </div>

        {error ? (
          <Notice title='โหลดข้อมูลไม่สำเร็จ'>
            {describeTradingError(error)}
          </Notice>
        ) : loading ? (
          <div className='flex flex-1 items-center justify-center py-16 text-muted-foreground'>
            <Loader2 className='me-2 size-4 animate-spin' /> กำลังโหลด...
          </div>
        ) : viewer.data === false ? (
          <Notice title='บัญชีนี้ยังไม่มีสิทธิ์ดูข้อมูลเทรด'>
            ต้องเพิ่ม user id ของบัญชีนี้ลงตาราง trading.viewers ใน Supabase
            ก่อน (ดู mt5-sync/README.md)
          </Notice>
        ) : !account ? (
          <Notice title='ยังไม่มีบัญชี MT5'>
            <p>เพิ่มบัญชีแรก แล้ว mt5-sync บนคอมจะดึงประวัติให้ในรอบถัดไป</p>
            <Button
              size='sm'
              className='mt-2'
              onClick={() => openDialog({ type: 'add' })}
            >
              <Plus /> เพิ่มบัญชี
            </Button>
          </Notice>
        ) : (
          <AccountTrades account={account} positions={accountPositions} />
        )}
      </Main>
    </>
  )
}

function AccountTrades({
  account,
  positions,
}: {
  account: TradingAccount
  positions: Position[]
}) {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const view = search.view ?? 'list'

  const tabs = (
    <Tabs
      value={view}
      onValueChange={(v) =>
        navigate({
          search: (prev) => ({
            ...prev,
            view: v === 'list' ? undefined : (v as typeof search.view),
          }),
        })
      }
    >
      <TabsList className='max-w-full justify-start overflow-x-auto'>
        <TabsTrigger value='list'>รายการเทรด</TabsTrigger>
        <TabsTrigger value='calendar'>ปฏิทิน</TabsTrigger>
        <TabsTrigger value='advanced'>Advanced Statistics</TabsTrigger>
        <TabsTrigger value='sessions'>Sessions</TabsTrigger>
        <TabsTrigger value='weekdays'>รายวัน</TabsTrigger>
      </TabsList>
    </Tabs>
  )

  // key: start fresh (filters, open day) when switching accounts
  if (view === 'advanced' || view === 'sessions' || view === 'weekdays') {
    return (
      <AnalyticsView
        key={account.login}
        kind={view}
        positions={positions}
        account={account}
        tabs={tabs}
      />
    )
  }
  return view === 'calendar' ? (
    <CalendarView
      key={account.login}
      positions={positions}
      account={account}
      tabs={tabs}
    />
  ) : (
    <TradesTable
      key={account.login}
      data={positions}
      account={account}
      tabs={tabs}
      empty={<NoTrades account={account} />}
    />
  )
}

function NoTrades({ account }: { account: TradingAccount }) {
  const state = syncState(account)
  return (
    <span>
      ยังไม่มีเทรดในบัญชีนี้
      {state.tone !== 'ok' && ` (${state.text})`}
    </span>
  )
}

function AccountLine({ account }: { account: TradingAccount | null }) {
  if (!account) {
    return <p className='text-muted-foreground'>บัญชี MT5 ที่ sync ไว้</p>
  }
  const state = syncState(account)
  return (
    <p className='text-sm text-muted-foreground'>
      <span className='font-medium text-foreground'>
        {accountLabel(account)}
      </span>{' '}
      {accountSubLabel(account)} · {account.currency ?? '—'} ·{' '}
      <span className={cn(state.tone === 'error' && 'text-destructive')}>
        {state.text}
      </span>
    </p>
  )
}

function Notice({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <Alert>
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}
