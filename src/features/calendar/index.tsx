import { useMemo, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import {
  describeTradingError,
  useTradingData,
} from '@/features/trades/data/queries'
import { DayTradesSheet } from './components/day-trades-sheet'
import { MonthSummary } from './components/month-summary'
import { PnlCalendar } from './components/pnl-calendar'
import {
  type DayStats,
  type Month,
  groupByDay,
  initialMonth,
  monthKey,
  monthOfKey,
  shiftMonth,
  todayKey,
} from './lib/daily'
import { formatMonth } from './lib/format'

const route = getRouteApi('/_authenticated/calendar/')

export function ProfitCalendar() {
  const { viewer, accounts, positions } = useTradingData()
  const error = viewer.error ?? accounts.error ?? positions.error
  const loading =
    viewer.isPending ||
    (viewer.data === true && (accounts.isPending || positions.isPending))
  const refreshing = accounts.isFetching || positions.isFetching
  const days = useMemo(() => groupByDay(positions.data ?? []), [positions.data])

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
            <h2 className='text-2xl font-bold tracking-tight'>ปฏิทินกำไร</h2>
            <p className='text-sm text-muted-foreground'>
              กำไร/ขาดทุนสุทธิรายวัน นับตามเวลาปิดออเดอร์ (เวลาไทย)
            </p>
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
        ) : (
          <CalendarView days={days} currency={accounts.data?.[0]?.currency} />
        )}
      </Main>
    </>
  )
}

function CalendarView({
  days,
  currency,
}: {
  days: Map<string, DayStats>
  currency?: string | null
}) {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const today = todayKey()
  const month: Month = useMemo(
    () => (search.month ? monthOfKey(search.month) : initialMonth(days, today)),
    [search.month, days, today]
  )
  const [selected, setSelected] = useState<DayStats | null>(null)

  const prefix = monthKey(month)
  const monthDays = [...days.values()].filter((d) => d.key.startsWith(prefix))

  const goTo = (m: Month) =>
    navigate({ search: { month: monthKey(m) }, replace: true })

  return (
    <>
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          variant='outline'
          size='icon'
          aria-label='เดือนก่อน'
          onClick={() => goTo(shiftMonth(month, -1))}
        >
          <ChevronLeft />
        </Button>
        <h3 className='min-w-40 text-center text-lg font-semibold'>
          {formatMonth(month)}
        </h3>
        <Button
          variant='outline'
          size='icon'
          aria-label='เดือนถัดไป'
          onClick={() => goTo(shiftMonth(month, 1))}
        >
          <ChevronRight />
        </Button>
        <Button
          variant='ghost'
          size='sm'
          onClick={() => goTo(monthOfKey(today))}
          disabled={prefix === today.slice(0, 7)}
        >
          เดือนนี้
        </Button>
      </div>

      <MonthSummary days={monthDays} currency={currency} />

      <PnlCalendar
        month={month}
        days={days}
        today={today}
        onSelectDay={setSelected}
      />

      {!days.size && (
        <Notice title='ยังไม่มีข้อมูลเทรด'>
          รัน mt5-sync บนคอมที่ลง MT5 ไว้ (run_sync.bat) แล้วกดโหลดใหม่
        </Notice>
      )}

      <DayTradesSheet
        day={selected}
        currency={currency}
        onOpenChange={(open) => !open && setSelected(null)}
      />
    </>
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
