import { AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { TradesTable } from './components/trades-table'
import { describeTradingError, useTradingData } from './data/queries'
import { type TradingAccount } from './data/types'
import { formatDateTime } from './lib/format'

export function Trades() {
  const { viewer, accounts, positions } = useTradingData()
  const error = viewer.error ?? accounts.error ?? positions.error
  const loading =
    viewer.isPending ||
    (viewer.data === true && (accounts.isPending || positions.isPending))
  const refreshing = accounts.isFetching || positions.isFetching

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
            <AccountLine accounts={accounts.data ?? []} />
          </div>
          <Button
            variant='outline'
            size='sm'
            disabled={refreshing || viewer.data !== true}
            onClick={() => {
              accounts.refetch()
              positions.refetch()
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
        ) : !positions.data?.length ? (
          <Notice title='ยังไม่มีข้อมูลเทรด'>
            รัน mt5-sync บนคอมที่ลง MT5 ไว้ (run_sync.bat) แล้วกดโหลดใหม่
          </Notice>
        ) : (
          <TradesTable data={positions.data} accounts={accounts.data ?? []} />
        )}
      </Main>
    </>
  )
}

function AccountLine({ accounts }: { accounts: TradingAccount[] }) {
  if (!accounts.length) {
    return <p className='text-muted-foreground'>บัญชี MT5 ที่ sync ไว้</p>
  }
  return (
    <div className='text-sm text-muted-foreground'>
      {accounts.map((a) => (
        <p key={a.login}>
          {a.company ?? a.server} #{a.login} · {a.currency ?? '—'} · sync ล่าสุด{' '}
          {formatDateTime(a.last_synced_at)}
        </p>
      ))}
    </div>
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
