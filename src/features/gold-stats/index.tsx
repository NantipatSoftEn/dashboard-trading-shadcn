import { useMemo, useState } from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { timeAgo } from '@/features/accounts/lib/account'
import { H4DayCard } from '@/features/gold-chart/components/h4-day-card'
import { RunHistory } from '@/features/gold-chart/components/run-history'
import { RunStatsCard } from '@/features/gold-chart/components/run-stats-card'
import { WeekdayCard } from '@/features/gold-chart/components/weekday-card'
import { useCandles, usePriceSource } from '@/features/gold-chart/data/queries'
import { useRunStatsSettings } from '@/features/gold-chart/data/run-settings'
import { type Candle, type Timeframe } from '@/features/gold-chart/lib/candles'
import {
  rangeBounds,
  ruleLabel,
  runStats,
} from '@/features/gold-chart/lib/runs'
import { describeTradingError } from '@/features/trades/data/queries'

const route = getRouteApi('/_authenticated/gold-stats/')

function RunsTab({
  d1,
  point,
}: {
  d1: ReturnType<typeof useCandles>
  point: number
}) {
  const navigate = useNavigate()
  const [settings, setSettings] = useRunStatsSettings()
  const [active, setActive] = useState<string | null>(null)
  // "ตามกราฟ" needs the chart; on this page it reads as everything
  const range = settings.range === 'chart' ? 'all' : settings.range
  const bounds = useMemo<[number | undefined, number | undefined]>(() => {
    const d = d1.data
    if (!d?.length) return [undefined, undefined]
    return rangeBounds(range, d[d.length - 1].server)
  }, [d1.data, range])
  const results = useMemo(
    () =>
      settings.rules.map((rule) =>
        runStats(
          d1.data ?? [],
          point,
          rule,
          settings.lookahead,
          bounds[0],
          bounds[1]
        )
      ),
    [d1.data, point, settings.rules, settings.lookahead, bounds]
  )
  const barCount = useMemo(
    () =>
      (d1.data ?? []).filter(
        (c) => bounds[0] === undefined || c.server >= bounds[0]
      ).length,
    [d1.data, bounds]
  )
  const idx = settings.rules.findIndex((r) => r.id === active)

  return (
    <RunStatsCard
      settings={{ ...settings, range }}
      onSettings={setSettings}
      results={results}
      activeId={active}
      onSelect={setActive}
      loading={d1.isLoading}
      barCount={barCount}
    >
      {idx >= 0 && d1.data && (
        <RunHistory
          key={active}
          title={ruleLabel(settings.rules[idx])}
          candles={d1.data}
          bars={results[idx].bars}
          lookahead={settings.lookahead}
          point={point}
          onPick={(index) =>
            navigate({
              to: '/gold-chart',
              search: { tf: 'D1', run: active!, at: d1.data![index].server },
            })
          }
        />
      )}
    </RunStatsCard>
  )
}

export function GoldStats() {
  const search = route.useSearch()
  const nav = route.useNavigate()
  const navigate = useNavigate()
  const tab = search.tab ?? 'runs'

  const source = usePriceSource()
  const symbol = source.data?.resolved_symbol ?? source.data?.symbol ?? null
  const version = {
    syncedAt: source.data?.synced_at ?? null,
    resetAt: source.data?.candles_reset_at ?? null,
  }
  const d1 = useCandles(symbol, 'D1', version)
  // H4 is only loaded when its tab is open
  const h4 = useCandles(tab === 'h4' ? symbol : null, 'H4', version)
  const digits = source.data?.digits ?? 2
  const point = source.data?.point ?? Math.pow(10, -digits)

  const openChart = (
    tf: Timeframe,
    data: Candle[] | undefined,
    index: number
  ) =>
    data?.[index] &&
    navigate({ to: '/gold-chart', search: { tf, at: data[index].server } })

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main fluid className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div>
          <h2 className='text-2xl font-bold tracking-tight'>
            สถิติทองคำ {symbol && <span>· {symbol}</span>}
          </h2>
          <p className='text-sm text-muted-foreground'>
            สถิติจากแท่งเทียน MT5 ชุดเดียวกับหน้ากราฟทองคำ ·
            คลิกการ์ดประวัติเพื่อเปิดแท่งนั้นบนกราฟ
            {source.data?.synced_at &&
              ` · sync ล่าสุด ${timeAgo(source.data.synced_at)}`}
          </p>
        </div>

        {source.isError && (
          <Alert variant='destructive'>
            <AlertTriangle className='size-4' />
            <AlertTitle>โหลดข้อมูลไม่สำเร็จ</AlertTitle>
            <AlertDescription>
              {describeTradingError(source.error)}
            </AlertDescription>
          </Alert>
        )}

        <Tabs
          value={tab}
          onValueChange={(v) =>
            nav({
              search: {
                tab: v === 'runs' ? undefined : (v as typeof search.tab),
              },
            })
          }
        >
          <TabsList>
            <TabsTrigger value='runs'>วิ่งแล้วกลับตัว</TabsTrigger>
            <TabsTrigger value='weekdays'>วันในสัปดาห์</TabsTrigger>
            <TabsTrigger value='h4'>แท่ง H4 ในวัน</TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === 'weekdays' ? (
          <WeekdayCard
            candles={d1.data ?? []}
            point={point}
            loading={d1.isLoading}
            onPick={(i) => openChart('D1', d1.data, i)}
          />
        ) : tab === 'h4' ? (
          <H4DayCard
            candles={h4.data ?? []}
            point={point}
            loading={h4.isLoading || (!h4.data && !!symbol)}
            onPick={(i) => openChart('H4', h4.data, i)}
          />
        ) : (
          <RunsTab d1={d1} point={point} />
        )}
      </Main>
    </>
  )
}
