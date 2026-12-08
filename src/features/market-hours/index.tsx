import { getRouteApi } from '@tanstack/react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { MarketCards } from './components/market-cards'
import { MarketClock } from './components/market-clock'
import { MarketTimeline } from './components/market-timeline'
import { MARKETS, marketStatus } from './lib/markets'
import { useNow } from './lib/use-now'

const route = getRouteApi('/_authenticated/market-hours/')

export function MarketHours() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const view = search.view ?? 'clock'
  const now = useNow()
  const statuses = MARKETS.map((m) => marketStatus(m, now))

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div>
          <h2 className='text-2xl font-bold tracking-tight'>เวลาตลาด</h2>
          <p className='text-sm text-muted-foreground'>
            ตอนนี้อยู่ช่วงตลาดไหน เวลาไทย (GMT+7) ปรับ daylight saving ให้เอง
          </p>
        </div>

        <Tabs
          value={view}
          onValueChange={(v) =>
            navigate({
              search: {
                view: v === 'clock' ? undefined : (v as typeof search.view),
              },
            })
          }
        >
          <TabsList>
            <TabsTrigger value='clock'>นาฬิกา</TabsTrigger>
            <TabsTrigger value='timeline'>ไทม์ไลน์</TabsTrigger>
            <TabsTrigger value='markets'>รายตลาด</TabsTrigger>
          </TabsList>
        </Tabs>

        {view === 'timeline' ? (
          <MarketTimeline now={now} />
        ) : view === 'markets' ? (
          <MarketCards now={now} statuses={statuses} />
        ) : (
          <MarketClock now={now} statuses={statuses} />
        )}
      </Main>
    </>
  )
}
