import { useCallback, useMemo, useState } from 'react'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { timeAgo } from '@/features/accounts/lib/account'
import { DayCandlesCard } from '@/features/gold-chart/components/day-candles-card'
import { H4DayCard } from '@/features/gold-chart/components/h4-day-card'
import { PaCard } from '@/features/gold-chart/components/pa-card'
import { PhaseChip } from '@/features/gold-chart/components/phase-chip'
import { RunHistory } from '@/features/gold-chart/components/run-history'
import { RunStatsCard } from '@/features/gold-chart/components/run-stats-card'
import { WeekdayCard } from '@/features/gold-chart/components/weekday-card'
import { usePaSettings } from '@/features/gold-chart/data/pa-settings'
import { loadPhaseSettings } from '@/features/gold-chart/data/phase-settings'
import { useCandles, usePriceSource } from '@/features/gold-chart/data/queries'
import { useRunStatsSettings } from '@/features/gold-chart/data/run-settings'
import { type Candle, type Timeframe } from '@/features/gold-chart/lib/candles'
import { paStats } from '@/features/gold-chart/lib/pa-reversals'
import {
  detectPhases,
  knownPhases,
  PHASE_INFO,
  type PhaseBar,
} from '@/features/gold-chart/lib/phases'
import { ruleLabel, runStats } from '@/features/gold-chart/lib/runs'
import {
  DEFAULT_STATS_RANGE,
  parseStatsRange,
  PHASE_FILTERS,
  type PhaseFilter,
  phaseForBars,
  phaseKeep,
  type PhaseMode,
  statsBounds,
  type StatsRange,
} from '@/features/gold-chart/lib/stats-scope'
import { type StatsScope } from '@/features/gold-chart/lib/weekdays'
import { describeTradingError } from '@/features/trades/data/queries'
import { StatsToolbar } from './components/stats-toolbar'

const route = getRouteApi('/_authenticated/gold-stats/')

const RANGE_KEY = 'gold-stats.range'
const PHASE_KEY = 'gold-stats.phase'

type PhaseFilterSettings = { filter: PhaseFilter; mode: PhaseMode }

function loadRange(): StatsRange {
  try {
    return parseStatsRange(
      JSON.parse(localStorage.getItem(RANGE_KEY) ?? 'null')
    )
  } catch {
    return DEFAULT_STATS_RANGE
  }
}

function loadPhaseFilter(): PhaseFilterSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(PHASE_KEY) ?? '{}')
    return {
      filter: PHASE_FILTERS.includes(saved.filter) ? saved.filter : 'all',
      mode: saved.mode === 'hindsight' ? 'hindsight' : 'known',
    }
  } catch {
    return { filter: 'all', mode: 'known' }
  }
}

/** Phases of one series: as known at each close, with hindsight, and as counted. */
function usePhases(data: Candle[] | undefined, mode: PhaseMode) {
  const [params] = useState(() => loadPhaseSettings().params)
  const both = useMemo(() => {
    if (!data?.length) return null
    return {
      known: knownPhases(data, params),
      hindsight: detectPhases(data, params).bars,
    }
  }, [data, params])
  const counted = useMemo(
    () => (both ? phaseForBars(mode, both.known, both.hindsight) : []),
    [both, mode]
  )
  return { current: both?.known[both.known.length - 1] ?? null, counted }
}

/** Index of the first and last bar inside [from, to]. */
function spanOf(
  data: Candle[] | undefined,
  [from, to]: [number | undefined, number | undefined]
): [number, number] | null {
  if (!data?.length) return null
  let first = -1
  let last = -1
  for (let i = 0; i < data.length; i++) {
    const t = data[i].server
    if ((from !== undefined && t < from) || (to !== undefined && t > to))
      continue
    if (first < 0) first = i
    last = i
  }
  return first < 0 ? null : [data[first].server, data[last].server]
}

function CurrentPhase({
  tf,
  phase,
  onOpen,
}: {
  tf: Timeframe
  phase: PhaseBar | null
  onOpen: () => void
}) {
  if (!phase) return null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type='button'
          onClick={onOpen}
          className='rounded focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
        >
          <PhaseChip
            phase={phase}
            prefix={`${tf} ตอนนี้: `}
            className='px-2 py-1 text-xs'
          />
        </button>
      </TooltipTrigger>
      <TooltipContent className='max-w-80'>
        {PHASE_INFO[phase.phase].label}: {PHASE_INFO[phase.phase].rule} · ณ แท่ง{' '}
        {tf} ล่าสุด (แท่งที่ยังไม่ปิดอาจเปลี่ยนได้) · คลิกเพื่อเปิดกราฟ {tf}
      </TooltipContent>
    </Tooltip>
  )
}

function RunsTab({
  d1,
  point,
  scope,
  phaseOf,
}: {
  d1: ReturnType<typeof useCandles>
  point: number
  scope: StatsScope
  phaseOf?: (index: number) => PhaseBar | null
}) {
  const navigate = useNavigate()
  const [settings, setSettings] = useRunStatsSettings()
  const [active, setActive] = useState<string | null>(null)
  const results = useMemo(
    () =>
      settings.rules.map((rule) =>
        runStats(
          d1.data ?? [],
          point,
          rule,
          settings.lookahead,
          scope.from,
          scope.to,
          scope.keep
        )
      ),
    [d1.data, point, settings.rules, settings.lookahead, scope]
  )
  const barCount = useMemo(
    () =>
      (d1.data ?? []).filter(
        (c, i) =>
          (scope.from === undefined || c.server >= scope.from) &&
          (scope.to === undefined || c.server <= scope.to) &&
          (!scope.keep || scope.keep(i))
      ).length,
    [d1.data, scope]
  )
  const idx = settings.rules.findIndex((r) => r.id === active)

  return (
    <RunStatsCard
      settings={settings}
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
          phaseOf={phaseOf}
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
  // H4 is needed for its current phase on every tab
  const h4 = useCandles(symbol, 'H4', version)
  const [paSettings, setPaSettings] = usePaSettings()
  const paTf = paSettings.tf
  // H1 only loads for the PA tab
  const h1 = useCandles(
    tab === 'pa' && paTf === 'H1' ? symbol : null,
    'H1',
    version
  )
  const paCandles = paTf === 'H1' ? h1 : paTf === 'H4' ? h4 : d1
  const digits = source.data?.digits ?? 2
  const point = source.data?.point ?? Math.pow(10, -digits)

  const [range, setRangeState] = useState(loadRange)
  const setRange = useCallback((r: StatsRange) => {
    setRangeState(r)
    localStorage.setItem(RANGE_KEY, JSON.stringify(r))
  }, [])
  const [phaseSettings, setPhaseSettings] = useState(loadPhaseFilter)
  const updatePhase = (next: Partial<PhaseFilterSettings>) =>
    setPhaseSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(PHASE_KEY, JSON.stringify(merged))
      return merged
    })

  const d1Phases = usePhases(d1.data, phaseSettings.mode)
  const h4Phases = usePhases(h4.data, phaseSettings.mode)
  const h1Phases = usePhases(
    tab === 'pa' && paTf === 'H1' ? h1.data : undefined,
    phaseSettings.mode
  )
  const tabTf: Timeframe = tab === 'h4' ? 'H4' : tab === 'pa' ? paTf : 'D1'
  const tabData = tabTf === 'H1' ? h1.data : tabTf === 'H4' ? h4.data : d1.data
  const tabPhases =
    tabTf === 'H1' ? h1Phases : tabTf === 'H4' ? h4Phases : d1Phases
  const lastServer = tabData?.length
    ? tabData[tabData.length - 1].server
    : undefined
  const bounds = useMemo(
    () =>
      lastServer === undefined
        ? ([undefined, undefined] as [undefined, undefined])
        : statsBounds(range, lastServer),
    [range, lastServer]
  )
  const scope = useMemo<StatsScope>(
    () => ({
      from: bounds[0],
      to: bounds[1],
      keep: phaseKeep(phaseSettings.filter, tabPhases.counted),
    }),
    [bounds, phaseSettings.filter, tabPhases.counted]
  )
  const phaseOf = useCallback(
    (i: number) => tabPhases.counted[i] ?? null,
    [tabPhases.counted]
  )
  const span = useMemo(() => spanOf(tabData, bounds), [tabData, bounds])
  const phaseFiltered = phaseSettings.filter !== 'all'
  const pa = useMemo(
    () =>
      tab === 'pa' && paCandles.data?.length
        ? paStats(
            paCandles.data,
            point,
            paSettings,
            scope.from,
            scope.to,
            scope.keep
          )
        : null,
    [tab, paCandles.data, point, paSettings, scope]
  )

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
          <div className='mt-2 flex flex-wrap items-center gap-2'>
            <CurrentPhase
              tf='H4'
              phase={h4Phases.current}
              onOpen={() =>
                navigate({ to: '/gold-chart', search: { tf: 'H4' } })
              }
            />
            <CurrentPhase
              tf='D1'
              phase={d1Phases.current}
              onOpen={() =>
                navigate({ to: '/gold-chart', search: { tf: 'D1' } })
              }
            />
          </div>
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
          <TabsList className='max-w-full justify-start overflow-x-auto'>
            <TabsTrigger value='runs'>วิ่งแล้วกลับตัว</TabsTrigger>
            <TabsTrigger value='weekdays'>วันในสัปดาห์</TabsTrigger>
            <TabsTrigger value='h4'>แท่ง H4 ในวัน</TabsTrigger>
            <TabsTrigger value='days'>แท่งตามวัน</TabsTrigger>
            <TabsTrigger value='pa'>PA กลับตัว</TabsTrigger>
          </TabsList>
        </Tabs>

        <StatsToolbar
          range={range}
          onRange={setRange}
          span={span}
          phaseFilter={phaseSettings.filter}
          onPhaseFilter={(filter) => updatePhase({ filter })}
          phaseMode={phaseSettings.mode}
          onPhaseMode={(mode) => updatePhase({ mode })}
          phaseTf={tabTf}
        />

        {tab === 'pa' ? (
          <PaCard
            settings={paSettings}
            onSettings={setPaSettings}
            stats={pa}
            candles={paCandles.data ?? []}
            loading={paCandles.isLoading || (!paCandles.data && !!symbol)}
            onPick={(i) => openChart(paTf, paCandles.data, i)}
            phaseOf={phaseOf}
          />
        ) : tab === 'weekdays' ? (
          <WeekdayCard
            candles={d1.data ?? []}
            point={point}
            loading={d1.isLoading}
            onPick={(i) => openChart('D1', d1.data, i)}
            scope={scope}
            phaseOf={phaseOf}
            phaseFiltered={phaseFiltered}
          />
        ) : tab === 'days' ? (
          <DayCandlesCard
            candles={d1.data ?? []}
            point={point}
            digits={digits}
            loading={d1.isLoading || (!d1.data && !!symbol)}
            onPick={(i) => openChart('D1', d1.data, i)}
            scope={scope}
            phaseOf={phaseOf}
          />
        ) : tab === 'h4' ? (
          <H4DayCard
            candles={h4.data ?? []}
            point={point}
            loading={h4.isLoading || (!h4.data && !!symbol)}
            onPick={(i) => openChart('H4', h4.data, i)}
            scope={scope}
            phaseOf={phaseOf}
            phaseFiltered={phaseFiltered}
          />
        ) : (
          <RunsTab d1={d1} point={point} scope={scope} phaseOf={phaseOf} />
        )}
      </Main>
    </>
  )
}
