import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getRouteApi, Link } from '@tanstack/react-router'
import { type UTCTimestamp } from 'lightweight-charts'
import {
  AlertTriangle,
  Download,
  Info,
  Maximize2,
  Minimize2,
  Settings2,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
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
import { useSelectedAccount } from '@/features/accounts/data/selected-account'
import { accountLabel, timeAgo } from '@/features/accounts/lib/account'
import { describeTradingError } from '@/features/trades/data/queries'
import {
  CandleChart,
  type ChartMarker,
  type ChartPriceLine,
  SD_COLOR,
} from './components/candle-chart'
import { CandleTable, PAGE_SIZE } from './components/candle-table'
import { DAY_LABEL_MAX_BARS } from './components/day-label-primitive'
import { DrawingSelection, DrawingToolbar } from './components/drawing-toolbar'
import { PhaseForecastCard } from './components/phase-forecast-card'
import { PriceSourceDialog } from './components/price-source-dialog'
import { ROUND_COLOR } from './components/round-primitive'
import { RUN_HELD_COLOR, RUN_REVERSED_COLOR } from './components/run-stats-card'
import { useDrawingTools } from './components/use-drawing-tools'
import { VWAP_COLOR } from './components/vwap-primitive'
import {
  loadPhaseSettings,
  PHASE_STORAGE_KEY,
  type PhaseSettings,
} from './data/phase-settings'
import { useCandles, usePriceSource } from './data/queries'
import { useRunStatsSettings } from './data/run-settings'
import {
  barIndexAt,
  buildRows,
  type CandleFilters,
  DEFAULT_TIMEFRAME,
  type Direction,
  filterRows,
  isIntraday,
  type Pattern,
  PATTERN_INFO,
  PATTERNS,
  type Session,
  SESSION_INFO,
  SESSIONS,
  summarize,
  type Timeframe,
  TIMEFRAMES,
  type TimeMode,
  toCsv,
} from './lib/candles'
import {
  DEFAULT_PHASE_PARAMS,
  detectPhases,
  type Phase,
  phaseColor,
  PHASE_INFO,
  type PhaseParams,
  PHASES,
} from './lib/phases'
import {
  branchPath,
  computeProjection,
  type Projection,
  projectionSupported,
} from './lib/projection'
import {
  DEFAULT_ROUND_SETTINGS,
  ROUND_STEPS,
  type RoundSettings,
} from './lib/round-numbers'
import { rangeBounds, ruleLabel, runStats } from './lib/runs'
import {
  computeSdBands,
  DEFAULT_SD_SETTINGS,
  SD_BANDS,
  SD_MIN_LENGTH,
  type SdSettings,
  sdExtremes,
} from './lib/sd-bands'
import {
  DEFAULT_SETUP_PARAMS,
  detectPendingSetups,
  detectSetups,
  type Setup,
  SETUP_STEPS,
  type SetupParams,
  type SetupSide,
  setupStats,
} from './lib/setups'
import {
  computeVwap,
  DEFAULT_VWAP_SETTINGS,
  effectiveVwapPeriod,
  VWAP_BANDS,
  VWAP_PERIOD_LABEL,
  VWAP_PERIODS,
  type VwapSettings,
  vwapPeriodsFor,
} from './lib/vwap'

/** Most of the window, but never squashed on short screens */
const CHART_HEIGHT = 'h-[calc(100svh-16rem)] min-h-[480px]'

const route = getRouteApi('/_authenticated/gold-chart/')

const EMPTY_FILTERS: CandleFilters = {
  sessions: [],
  patterns: [],
  directions: [],
  phases: [],
}

const VWAP_STORAGE_KEY = 'gold-chart.vwap'

function loadVwapSettings(): VwapSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(VWAP_STORAGE_KEY) ?? '{}')
    return {
      show: saved.show ?? DEFAULT_VWAP_SETTINGS.show,
      period: VWAP_PERIODS.includes(saved.period)
        ? saved.period
        : DEFAULT_VWAP_SETTINGS.period,
      bands: Array.isArray(saved.bands)
        ? VWAP_BANDS.filter((b) => saved.bands.includes(b))
        : DEFAULT_VWAP_SETTINGS.bands,
    }
  } catch {
    return DEFAULT_VWAP_SETTINGS
  }
}

const SD_STORAGE_KEY = 'gold-chart.sd'

function loadSdSettings(): SdSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SD_STORAGE_KEY) ?? '{}')
    const length = Number(saved.length)
    return {
      show: saved.show ?? DEFAULT_SD_SETTINGS.show,
      length:
        Number.isFinite(length) && length >= SD_MIN_LENGTH
          ? Math.round(length)
          : DEFAULT_SD_SETTINGS.length,
      bands: Array.isArray(saved.bands)
        ? SD_BANDS.filter((b) => saved.bands.includes(b))
        : DEFAULT_SD_SETTINGS.bands,
    }
  } catch {
    return DEFAULT_SD_SETTINGS
  }
}

const ROUND_STORAGE_KEY = 'gold-chart.round'

function loadRoundSettings(): RoundSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(ROUND_STORAGE_KEY) ?? '{}')
    return {
      show: saved.show ?? DEFAULT_ROUND_SETTINGS.show,
      step: ROUND_STEPS.includes(saved.step)
        ? saved.step
        : DEFAULT_ROUND_SETTINGS.step,
    }
  } catch {
    return DEFAULT_ROUND_SETTINGS
  }
}

const SD_MARKER_COLOR = '#ea580c'

const DAY_LABEL_STORAGE_KEY = 'gold-chart.day-labels'

function loadDayLabels() {
  try {
    return localStorage.getItem(DAY_LABEL_STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

const PROJECTION_STORAGE_KEY = 'gold-chart.projection'

function loadProjection() {
  try {
    return localStorage.getItem(PROJECTION_STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

/** Faded ghost path: more likely branch is drawn stronger */
const projectionAlpha = (p: number) => 0.12 + 0.5 * p

const SETUP_STORAGE_KEY = 'gold-chart.setups'

type SetupSettings = { show: boolean; params: SetupParams }

function loadSetupSettings(): SetupSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETUP_STORAGE_KEY) ?? '{}')
    return {
      show: saved.show ?? true,
      params: { ...DEFAULT_SETUP_PARAMS, ...saved.params },
    }
  } catch {
    return { show: true, params: DEFAULT_SETUP_PARAMS }
  }
}

const SETUP_FIELDS: {
  key: keyof SetupParams
  label: string
  step: number
  min: number
}[] = [
  {
    key: 'bodyBars',
    label: 'แท่งอ้างอิง: body ยาวสุดในกี่แท่ง',
    step: 1,
    min: 1,
  },
  {
    key: 'bodyAtr',
    label: 'แท่งอ้างอิง: body อย่างน้อย (× ATR)',
    step: 0.1,
    min: 0,
  },
  {
    key: 'paAtr',
    label: 'ข้อ 5 PA แท่งคู่: body อย่างน้อย (× ATR)',
    step: 0.1,
    min: 0,
  },
  {
    key: 'tolAtr',
    label: 'นับว่าเลยเส้นเมื่อเกิน (× ATR)',
    step: 0.05,
    min: 0,
  },
  {
    key: 'maxBars',
    label: 'ข้อ 1–8 และ Limit ต้องจบใน (แท่ง)',
    step: 1,
    min: 8,
  },
]

const BUY_COLOR = '#2563eb'
const SELL_COLOR = '#db2777'

const OUTCOME_LABEL = { tp: 'ถึง TP', sl: 'โดน SL', open: 'ยังไม่จบ' } as const

/** Step numbers 1–7 of a setup as chart markers; steps on one bar share one label. */
function stepMarkers(
  s: Pick<Setup, 'side' | 'refIdx' | 'steps'>,
  rows: { display: number }[]
): ChartMarker[] {
  const byBar = new Map<number, number[]>()
  s.steps.slice(0, 7).forEach((idx, k) => {
    byBar.set(idx, [...(byBar.get(idx) ?? []), k + 1])
  })
  const buy = s.side === 'buy'
  const list: ChartMarker[] = [...byBar].flatMap(([idx, nums]) =>
    rows[idx]
      ? [
          {
            time: rows[idx].display as UTCTimestamp,
            position: buy ? 'belowBar' : 'aboveBar',
            shape: 'circle',
            size: 0.4,
            color: '#f59e0b',
            text: nums.join(','),
          } satisfies ChartMarker,
        ]
      : []
  )
  if (rows[s.refIdx]) {
    list.push({
      time: rows[s.refIdx].display as UTCTimestamp,
      position: buy ? 'belowBar' : 'aboveBar',
      shape: 'square',
      size: 0.4,
      color: '#a1a1aa',
      text: 'อ้างอิง',
    })
  }
  return list
}

const PARAM_FIELDS: {
  key: keyof PhaseParams
  label: string
  step: number
  min: number
}[] = [
  {
    key: 'consMinBars',
    label: 'พักตัว (Consolidation): จำนวนแท่งขั้นต่ำ',
    step: 1,
    min: 2,
  },
  {
    key: 'consMaxAtr',
    label: 'พักตัว (Consolidation): กรอบไม่เกิน (× ATR)',
    step: 0.1,
    min: 0.1,
  },
  {
    key: 'dispMinAtr',
    label: 'Displacement: body ขั้นต่ำ (× ATR)',
    step: 0.1,
    min: 0.1,
  },
  { key: 'dispWithin', label: 'Displacement: ภายใน (แท่ง)', step: 1, min: 1 },
]

/** Background colour swatch of a phase; expansion shows its up and down colours. */
function PhaseSwatch({ phase }: { phase: Phase }) {
  if (phase === 'expansion') {
    return (
      <span className='flex'>
        <span
          className='size-2.5 rounded-s-sm'
          style={{ backgroundColor: phaseColor({ phase, dir: 1 }) }}
        />
        <span
          className='size-2.5 rounded-e-sm'
          style={{ backgroundColor: phaseColor({ phase, dir: -1 }) }}
        />
      </span>
    )
  }
  return (
    <span
      className='size-2.5 rounded-sm'
      style={{ backgroundColor: PHASE_INFO[phase].color }}
    />
  )
}

function Chip({
  active,
  onClick,
  title,
  disabled,
  children,
}: {
  active: boolean
  onClick: () => void
  title?: string
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <Button
      type='button'
      size='sm'
      variant={active ? 'default' : 'outline'}
      aria-pressed={active}
      onClick={onClick}
      title={title}
      disabled={disabled}
      className='h-8 px-3'
    >
      {children}
    </Button>
  )
}

const toggle = <T,>(list: T[], v: T) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v]

function Stat({
  label,
  value,
  tip,
}: {
  label: string
  value: string
  tip: string
}) {
  return (
    <div className='rounded-lg border p-3'>
      <Tooltip>
        <TooltipTrigger className='cursor-help text-xs text-muted-foreground underline decoration-dotted underline-offset-4'>
          {label}
        </TooltipTrigger>
        <TooltipContent>{tip}</TooltipContent>
      </Tooltip>
      <div className='mt-1 text-lg font-semibold tabular-nums'>{value}</div>
    </div>
  )
}

const fmt = (v: number | null, digits = 0, suffix = '') =>
  v === null ? '–' : `${v.toFixed(digits)}${suffix}`

export function GoldChart() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const tf: Timeframe = search.tf ?? DEFAULT_TIMEFRAME

  const source = usePriceSource()
  const { accounts, positions, account } = useSelectedAccount()
  const symbol = source.data?.resolved_symbol ?? source.data?.symbol ?? null
  const drawingTools = useDrawingTools(symbol, tf)
  const candles = useCandles(symbol, tf, {
    syncedAt: source.data?.synced_at ?? null,
    resetAt: source.data?.candles_reset_at ?? null,
  })
  // Run/reverse statistics always use D1 (same query as the chart when it shows D1)
  const d1 = useCandles(symbol, 'D1', {
    syncedAt: source.data?.synced_at ?? null,
    resetAt: source.data?.candles_reset_at ?? null,
  })
  const digits = source.data?.digits ?? 2
  const point = source.data?.point ?? Math.pow(10, -digits)

  const [mode, setMode] = useState<TimeMode>('thai')
  const [showTrades, setShowTrades] = useState(false)
  const [full, setFull] = useState(false)
  const toggleFull = () => {
    if (full) {
      setFull(false)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    } else {
      setFull(true)
      // Browser full screen where allowed; the chart fills the window either way
      document.documentElement.requestFullscreen?.().catch(() => {})
    }
  }
  useEffect(() => {
    if (!full) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    const onChange = () => !document.fullscreenElement && setFull(false)
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onChange)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onChange)
      document.body.style.overflow = ''
    }
  }, [full])
  const [phaseSettings, setPhaseSettings] = useState(loadPhaseSettings)
  const updatePhaseSettings = (next: Partial<PhaseSettings>) => {
    setPhaseSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(PHASE_STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }
  const showPhases = phaseSettings.show
  const [setupSettings, setSetupSettings] = useState(loadSetupSettings)
  const updateSetupSettings = (next: Partial<SetupSettings>) => {
    setSetupSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }
  const showSetups = setupSettings.show
  const [vwapSettings, setVwapSettings] = useState(loadVwapSettings)
  const updateVwapSettings = (next: Partial<VwapSettings>) => {
    setVwapSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(VWAP_STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }
  const [sdSettings, setSdSettings] = useState(loadSdSettings)
  const updateSdSettings = (next: Partial<SdSettings>) => {
    setSdSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(SD_STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }
  const showSd = sdSettings.show
  const [roundSettings, setRoundSettings] = useState(loadRoundSettings)
  const updateRoundSettings = (next: Partial<RoundSettings>) => {
    setRoundSettings((cur) => {
      const merged = { ...cur, ...next }
      localStorage.setItem(ROUND_STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }
  const [roundShown, setRoundShown] = useState<number | null>(null)
  const [dayLabels, setDayLabelsState] = useState(loadDayLabels)
  const setDayLabels = (v: boolean) => {
    setDayLabelsState(v)
    localStorage.setItem(DAY_LABEL_STORAGE_KEY, String(v))
  }
  const [showProjection, setShowProjectionState] = useState(loadProjection)
  const setShowProjection = (v: boolean) => {
    setShowProjectionState(v)
    localStorage.setItem(PROJECTION_STORAGE_KEY, String(v))
  }
  const [setupFilter, setSetupFilter] = useState<SetupSide[]>([])
  const [filters, setFilters] = useState<CandleFilters>(EMPTY_FILTERS)
  const [follow, setFollow] = useState(false)
  const [visible, setVisible] = useState<[number, number] | null>(null)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [scrollTo, setScrollTo] = useState<{
    index: number
    nonce: number
  } | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [runSettings] = useRunStatsSettings()
  const runActive = search.run ?? null

  const setTf = (next: Timeframe) => {
    setSelected(null)
    setPage(0)
    setVisible(null)
    navigate({
      search: (s) => ({
        ...s,
        tf: next === DEFAULT_TIMEFRAME ? undefined : next,
        // The run dots are D1 bars
        run: next === 'D1' ? s.run : undefined,
        at: undefined,
      }),
    })
  }

  const phases = useMemo(
    () => detectPhases(candles.data ?? [], phaseSettings.params),
    [candles.data, phaseSettings.params]
  )
  const vwapPeriod = effectiveVwapPeriod(tf, vwapSettings.period)
  const vwap = useMemo(
    () =>
      vwapSettings.show && vwapPeriod && candles.data?.length
        ? {
            points: computeVwap(candles.data, vwapPeriod),
            bands: vwapSettings.bands,
          }
        : null,
    [candles.data, vwapSettings.show, vwapSettings.bands, vwapPeriod]
  )
  const sdPoints = useMemo(
    () =>
      showSd && candles.data?.length
        ? computeSdBands(candles.data, sdSettings.length)
        : null,
    [candles.data, showSd, sdSettings.length]
  )
  const sd = useMemo(
    () =>
      sdPoints
        ? {
            points: sdPoints,
            bands: sdSettings.bands,
            length: sdSettings.length,
          }
        : null,
    [sdPoints, sdSettings.bands, sdSettings.length]
  )
  const rows = useMemo(
    () =>
      buildRows(
        candles.data ?? [],
        tf,
        point,
        mode,
        phases.bars,
        sdPoints ? sdExtremes(candles.data ?? [], sdPoints) : undefined
      ),
    [candles.data, tf, point, mode, phases, sdPoints]
  )
  // Wall clock when the page opened: tells a finished day from one still running
  const [openedAt] = useState(() => Date.now() / 1000)
  const projection = useMemo(
    () =>
      showProjection && candles.data?.length
        ? computeProjection(candles.data, tf, openedAt)
        : null,
    [candles.data, tf, showProjection, openedAt]
  )
  const projectionPaths = useMemo(() => {
    const data = candles.data
    if (!projection || !data?.length || !rows.length) return null
    const lastRow = rows[rows.length - 1]
    // chart time = broker time + this offset (Thai mode on intraday TFs)
    const offset = lastRow.display - data[data.length - 1].server
    const start = projection.current.start + offset
    const end = projection.current.end + offset
    const { odds, up, down } = projection
    const path = (b: typeof up) =>
      branchPath(
        lastRow.display,
        lastRow.close,
        start,
        end,
        tf,
        b.level,
        b.target,
        b.hit
      )
    return {
      up: path(up),
      down: path(down),
      upAlpha: projectionAlpha(odds.breakHigh),
      downAlpha: projectionAlpha(odds.breakLow),
      upTitle: `↑ ${Math.round(odds.breakHigh * 100)}%`,
      downTitle: `↓ ${Math.round(odds.breakLow * 100)}%`,
    }
  }, [projection, candles.data, rows, tf])
  const sdExtremeCount = useMemo(() => {
    let up = 0
    let down = 0
    for (const r of rows) {
      if (r.sdExtreme === 1) up++
      else if (r.sdExtreme === -1) down++
    }
    return { up, down }
  }, [rows])

  const setups = useMemo(
    () =>
      showSetups
        ? detectSetups(candles.data ?? [], point, setupSettings.params)
        : [],
    [candles.data, point, setupSettings.params, showSetups]
  )
  /** Setups still forming on the newest bars, most advanced first */
  const pendingSetups = useMemo(
    () =>
      showSetups
        ? detectPendingSetups(candles.data ?? [], point, setupSettings.params)
        : [],
    [candles.data, point, setupSettings.params, showSetups]
  )
  const pendingSetup = pendingSetups[0] ?? null
  /** Setup by its entry bar (step 8) */
  const setupAt = useMemo(
    () => new Map(setups.map((s) => [s.steps[7], s])),
    [setups]
  )

  // D1 bars the run statistics cover: a fixed range, or what the chart shows
  const runBounds = useMemo<[number | undefined, number | undefined]>(() => {
    const d = d1.data
    if (!d?.length) return [undefined, undefined]
    if (runSettings.range !== 'chart')
      return rangeBounds(runSettings.range, d[d.length - 1].server)
    const c = candles.data
    if (!visible || !c?.length) return [undefined, undefined]
    const a = c[Math.max(0, visible[0])]
    const b = c[Math.min(c.length - 1, visible[1])]
    // D1 bars open at 00:00 broker time: include the day of the first visible bar
    return [a ? a.server - (a.server % 86400) : undefined, b?.server]
  }, [d1.data, runSettings.range, candles.data, visible])
  const runResults = useMemo(
    () =>
      runSettings.rules.map((rule) =>
        runStats(
          d1.data ?? [],
          point,
          rule,
          runSettings.lookahead,
          runBounds[0],
          runBounds[1]
        )
      ),
    [d1.data, point, runSettings.rules, runSettings.lookahead, runBounds]
  )
  const runRuleIdx = runSettings.rules.findIndex((r) => r.id === runActive)
  /** The clicked rule's bars, only while the chart shows D1 */
  const runActiveBars = useMemo(
    () =>
      tf === 'D1' && runRuleIdx >= 0
        ? new Map(runResults[runRuleIdx].bars.map((b) => [b.index, b]))
        : null,
    [tf, runRuleIdx, runResults]
  )
  const clearRunRule = () => {
    setPage(0)
    navigate({ search: (s) => ({ ...s, run: undefined }) })
  }

  // Newest first, as a table of history usually reads
  const matched = useMemo(
    () =>
      filterRows(rows, {
        ...filters,
        sessions: isIntraday(tf) ? filters.sessions : [],
        sdExtremes: showSd ? filters.sdExtremes : [],
        indexRange: follow && visible ? visible : undefined,
      }).reverse(),
    [rows, filters, follow, visible, tf, showSd]
  )
  const filtered = useMemo(() => {
    let list = matched
    if (setupFilter.length)
      list = list.filter((r) => {
        const s = setupAt.get(r.index)
        return !!s && setupFilter.includes(s.side)
      })
    if (runActiveBars) list = list.filter((r) => runActiveBars.has(r.index))
    return list
  }, [matched, setupFilter, setupAt, runActiveBars])
  const summary = useMemo(() => summarize(filtered), [filtered])
  /** Backtest of the setups whose entry bar passes the filters */
  const setupSummary = useMemo(() => {
    const shown = filtered.flatMap((r) => {
      const s = setupAt.get(r.index)
      return s ? [s] : []
    })
    return {
      all: setupStats(shown),
      buy: setupStats(shown.filter((s) => s.side === 'buy')),
      sell: setupStats(shown.filter((s) => s.side === 'sell')),
    }
  }, [filtered, setupAt])

  // The setup drawn in full: the one the selected bar belongs to, else the
  // newest. With no bar selected, a setup forming on the newest bars wins.
  const selectedSetup = useMemo<Setup | null>(() => {
    if (selected === null) return null
    return (
      [...setups]
        .reverse()
        .find((s) => s.refIdx <= selected && selected <= s.steps[7]) ?? null
    )
  }, [setups, selected])
  const showPending = !selectedSetup && pendingSetup !== null
  const activeSetup = useMemo<Setup | null>(() => {
    if (selectedSetup) return selectedSetup
    if (pendingSetup) return null
    return setups.length ? setups[setups.length - 1] : null
  }, [setups, selectedSetup, pendingSetup])

  // The chart reports its visible bars while panning; settle before filtering
  const visibleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const onVisibleRange = useCallback((r: [number, number]) => {
    clearTimeout(visibleTimer.current)
    visibleTimer.current = setTimeout(() => setVisible(r), 150)
  }, [])
  useEffect(() => () => clearTimeout(visibleTimer.current), [])

  const onChartSelect = useCallback(
    (index: number) => {
      setSelected(index)
      const pos = filtered.findIndex((r) => r.index === index)
      if (pos >= 0) setPage(Math.floor(pos / PAGE_SIZE))
    },
    [filtered]
  )
  const chartCardRef = useRef<HTMLDivElement>(null)
  // ?at= from a statistics history card: open that bar and pick its table row
  const at = search.at
  useEffect(() => {
    const data = candles.data
    if (at === undefined || !data?.length) return
    let index = data.findIndex((c) => c.server >= at)
    if (index < 0) index = data.length - 1
    // Acting on a link (?at=) once its bars have loaded, then dropping it from the URL
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected(index)
    setScrollTo({ index, nonce: Date.now() })
    const pos = filtered.findIndex((r) => r.index === index)
    setPage(pos >= 0 ? Math.floor(pos / PAGE_SIZE) : 0)
    navigate({ search: (s) => ({ ...s, at: undefined }), replace: true })
    // Once per ?at=, when the bars are there
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, candles.data])
  const onRowClick = (index: number) => {
    setSelected(index)
    setScrollTo({ index, nonce: Date.now() })
  }

  const updateFilters = (next: Partial<CandleFilters>) => {
    setFilters((f) => ({ ...f, ...next }))
    setPage(0)
  }

  // Buy/sell arrows of the account picked in the sidebar
  const markers = useMemo<ChartMarker[]>(() => {
    if (!showTrades || !account || !candles.data?.length || !symbol) return []
    const list: ChartMarker[] = []
    const barAt = (iso: string | null) => {
      if (!iso) return null
      const i = barIndexAt(candles.data!, new Date(iso).getTime() / 1000)
      return i >= 0 ? rows[i] : null
    }
    for (const p of positions.data ?? []) {
      if (p.account_login !== account.login || p.symbol !== symbol) continue
      const buy = p.side === 'buy'
      const open = barAt(p.open_time)
      if (open) {
        list.push({
          time: open.display as UTCTimestamp,
          position: buy ? 'belowBar' : 'aboveBar',
          shape: buy ? 'arrowUp' : 'arrowDown',
          color: buy ? '#2563eb' : '#db2777',
          text: `${buy ? 'Buy' : 'Sell'} ${p.volume}`,
        })
      }
      const close = p.status === 'closed' ? barAt(p.close_time) : null
      if (close) {
        list.push({
          time: close.display as UTCTimestamp,
          position: buy ? 'aboveBar' : 'belowBar',
          shape: 'circle',
          color: p.net_profit >= 0 ? '#16a34a' : '#dc2626',
          text: `${p.net_profit >= 0 ? '+' : ''}${p.net_profit.toFixed(2)}`,
        })
      }
    }
    return list
  }, [showTrades, account, candles.data, rows, symbol, positions.data])

  const tradeCount = markers.filter((m) => m.shape !== 'circle').length

  const setupMarkers = useMemo<ChartMarker[]>(() => {
    if (!showSetups) return []
    const list: ChartMarker[] = []
    for (const s of setups) {
      const r = rows[s.steps[7]]
      if (!r) continue
      const buy = s.side === 'buy'
      list.push({
        time: r.display as UTCTimestamp,
        position: buy ? 'belowBar' : 'aboveBar',
        shape: buy ? 'arrowUp' : 'arrowDown',
        color: buy ? BUY_COLOR : SELL_COLOR,
        text: `${buy ? 'Buy' : 'Sell'} 8${s.outcome === 'tp' ? ' ✓' : s.outcome === 'sl' ? ' ✗' : ''}`,
      })
    }
    if (activeSetup) list.push(...stepMarkers(activeSetup, rows))
    else if (showPending && pendingSetup)
      list.push(...stepMarkers(pendingSetup, rows))
    return list
  }, [showSetups, setups, rows, activeSetup, showPending, pendingSetup])
  // Dots on bars that stretched past ±3 SD
  const sdMarkers = useMemo<ChartMarker[]>(
    () =>
      rows.flatMap((r) =>
        r.sdExtreme
          ? [
              {
                time: r.display as UTCTimestamp,
                position: r.sdExtreme > 0 ? 'aboveBar' : 'belowBar',
                shape: 'circle',
                size: 0.5,
                color: SD_MARKER_COLOR,
              } satisfies ChartMarker,
            ]
          : []
      ),
    [rows]
  )
  // Dots on the clicked run rule's bars: green reversed, grey not (yet)
  const runMarkers = useMemo<ChartMarker[]>(() => {
    if (!runActiveBars) return []
    const list: ChartMarker[] = []
    for (const b of runActiveBars.values()) {
      const r = rows[b.index]
      if (!r) continue
      list.push({
        time: r.display as UTCTimestamp,
        position: b.up ? 'aboveBar' : 'belowBar',
        shape: 'circle',
        color: b.reversed ? RUN_REVERSED_COLOR : RUN_HELD_COLOR,
        text: `${Math.round(b.reversal).toLocaleString('en-US')}`,
      })
    }
    return list
  }, [runActiveBars, rows])
  const allMarkers = useMemo(
    () => [...markers, ...setupMarkers, ...sdMarkers, ...runMarkers],
    [markers, setupMarkers, sdMarkers, runMarkers]
  )
  const setupLines = useMemo<ChartPriceLine[]>(() => {
    if (showSetups && showPending && pendingSetup) {
      const p = pendingSetup
      const buy = p.side === 'buy'
      const list: ChartPriceLine[] = [
        {
          price: p.level,
          color: '#f59e0b',
          title: buy ? 'T ต้านสำคัญ' : 'T รับสำคัญ',
          dashed: true,
        },
        {
          price: p.wick,
          color: '#ec4899',
          title: 'W ไส้',
          dashed: true,
        },
        {
          price: p.target,
          color: '#16a34a',
          title: buy ? 'R ต้านถัดไป' : 'S รับถัดไป',
          dashed: true,
        },
      ]
      if (p.support !== null)
        list.push({
          price: p.support,
          color: '#0d9488',
          title: buy ? 'P รับกลับตัว' : 'P ต้านกลับตัว',
          dashed: true,
        })
      if (p.limit !== null)
        list.push({
          price: p.limit,
          color: buy ? BUY_COLOR : SELL_COLOR,
          title: buy ? 'Buy Limit' : 'Sell Limit',
        })
      return list
    }
    if (!showSetups || !activeSetup) return []
    const s = activeSetup
    const buy = s.side === 'buy'
    return [
      {
        price: s.level,
        color: '#f59e0b',
        title: buy ? 'T ต้านสำคัญ' : 'T รับสำคัญ',
        dashed: true,
      },
      {
        price: s.entry,
        color: buy ? BUY_COLOR : SELL_COLOR,
        title: buy ? 'Buy Limit' : 'Sell Limit',
      },
      { price: s.sl, color: '#dc2626', title: 'SL = P', dashed: true },
      { price: s.tp, color: '#16a34a', title: 'TP = R', dashed: true },
    ]
  }, [showSetups, activeSetup, showPending, pendingSetup])

  const downloadCsv = () => {
    const csv = toCsv([...filtered].reverse(), digits, mode, setupAt)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${symbol}_${tf}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const sourceAccount = (accounts.data ?? []).find(
    (a) => a.login === source.data?.account_login
  )
  const hasFilters =
    !!filters.from ||
    !!filters.to ||
    filters.patterns.length > 0 ||
    filters.directions.length > 0 ||
    (filters.phases?.length ?? 0) > 0 ||
    (showSd && (filters.sdExtremes?.length ?? 0) > 0) ||
    setupFilter.length > 0 ||
    !!runActiveBars ||
    (isIntraday(tf) && filters.sessions.length > 0)

  const noData =
    source.isSuccess &&
    (!symbol || (candles.isSuccess && candles.data.length === 0))

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main fluid className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-3'>
          <div>
            <h2 className='text-2xl font-bold tracking-tight'>
              กราฟทองคำ {symbol && <span>· {symbol}</span>}
            </h2>
            <p className='text-sm text-muted-foreground'>
              แท่งเทียนจาก MT5 ของโบรกเกอร์ อัปเดตเมื่อรัน run_sync.bat
              {source.data?.synced_at &&
                ` · sync ล่าสุด ${timeAgo(source.data.synced_at)}`}
              {sourceAccount && ` · บัญชี ${accountLabel(sourceAccount)}`}
            </p>
          </div>
          <Button
            variant='outline'
            size='sm'
            onClick={() => setDialogOpen(true)}
          >
            <Settings2 className='size-4' /> แหล่งราคา
          </Button>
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
        {source.data?.sync_error && (
          <Alert className='border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>
            <AlertTriangle className='size-4' />
            <AlertTitle>ดึงแท่งเทียนรอบล่าสุดไม่สำเร็จ</AlertTitle>
            <AlertDescription className='text-amber-900/80 dark:text-amber-200/80'>
              {source.data.sync_error}
            </AlertDescription>
          </Alert>
        )}
        {noData && (
          <Alert>
            <Info className='size-4' />
            <AlertTitle>ยังไม่มีแท่งเทียน{symbol ? ` ${tf}` : ''}</AlertTitle>
            <AlertDescription>
              <ol className='list-decimal ps-4'>
                <li>
                  ใน MT5 ตัวที่ใช้ sync ไปที่ Tools → Options → Charts ตั้ง
                  &quot;Max bars in chart&quot; เป็น Unlimited
                </li>
                <li>
                  เลือกบัญชีที่จะใช้เป็นแหล่งราคาที่ปุ่ม &quot;แหล่งราคา&quot;
                  (ไม่เลือกก็ได้ จะใช้บัญชีแรก)
                </li>
                <li>รัน run_sync.bat หนึ่งครั้ง (ครั้งแรกใช้เวลาหลายนาที)</li>
              </ol>
            </AlertDescription>
          </Alert>
        )}

        <PhaseForecastCard
          symbol={symbol}
          version={{
            syncedAt: source.data?.synced_at ?? null,
            resetAt: source.data?.candles_reset_at ?? null,
          }}
          tf={tf}
          point={point}
          params={phaseSettings.params}
          selected={selected}
          onPickTf={setTf}
        />

        <Card
          ref={chartCardRef}
          className={cn(
            'gap-3 py-4',
            full && 'fixed inset-0 z-50 rounded-none border-0 py-3'
          )}
        >
          <CardContent
            className={cn('flex flex-col gap-3 px-4', full && 'min-h-0 flex-1')}
          >
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <div className='flex flex-wrap gap-1'>
                {TIMEFRAMES.map((t) => (
                  <Chip key={t} active={t === tf} onClick={() => setTf(t)}>
                    {t}
                  </Chip>
                ))}
              </div>
              <div className='flex flex-wrap items-center gap-4'>
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-phases'
                    checked={showPhases}
                    onCheckedChange={(v) => updatePhaseSettings({ show: v })}
                  />
                  <Label htmlFor='show-phases' className='text-sm font-normal'>
                    Price Delivery
                  </Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        className='size-7'
                        aria-label='ตั้งค่า Price Delivery'
                      >
                        <SlidersHorizontal className='size-4' />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align='end' className='w-80'>
                      <div className='flex flex-col gap-3'>
                        <div>
                          <p className='text-sm font-medium'>
                            ตั้งค่าการหา Phase
                          </p>
                          <p className='text-xs text-muted-foreground'>
                            ATR(14) ของแต่ละ TF ·
                            แท่งล่าสุดอาจเปลี่ยนสีเมื่อมีแท่งใหม่
                          </p>
                        </div>
                        {PARAM_FIELDS.map((f) => (
                          <div
                            key={f.key}
                            className='flex items-center justify-between gap-3'
                          >
                            <Label
                              htmlFor={`phase-${f.key}`}
                              className='text-xs font-normal'
                            >
                              {f.label}
                            </Label>
                            <Input
                              id={`phase-${f.key}`}
                              type='number'
                              className='h-8 w-20'
                              step={f.step}
                              min={f.min}
                              value={phaseSettings.params[f.key]}
                              onChange={(e) => {
                                const v = Number(e.target.value)
                                if (!Number.isFinite(v) || v < f.min) return
                                updatePhaseSettings({
                                  params: {
                                    ...phaseSettings.params,
                                    [f.key]: v,
                                  },
                                })
                              }}
                            />
                          </div>
                        ))}
                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() =>
                            updatePhaseSettings({
                              params: DEFAULT_PHASE_PARAMS,
                            })
                          }
                        >
                          ค่าเริ่มต้น
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-setups'
                    checked={showSetups}
                    onCheckedChange={(v) => {
                      updateSetupSettings({ show: v })
                      if (!v) setSetupFilter([])
                    }}
                  />
                  <Label htmlFor='show-setups' className='text-sm font-normal'>
                    กฎ 8 ข้อ
                    {showSetups && (
                      <span className='text-muted-foreground'>
                        {' '}
                        ({setups.length} สัญญาณ)
                      </span>
                    )}
                  </Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        className='size-7'
                        aria-label='ตั้งค่ากฎ 8 ข้อ'
                      >
                        <SlidersHorizontal className='size-4' />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align='end' className='w-80'>
                      <div className='flex flex-col gap-3'>
                        <div>
                          <p className='text-sm font-medium'>
                            ตั้งค่ากฎ 8 ข้อ Entry Buy/Sell
                          </p>
                          <p className='text-xs text-muted-foreground'>
                            ATR(14) ของแต่ละ TF · ข้อ 8 วาง Buy Limit ที่ Low
                            (Sell Limit ที่ High) ของแท่งข้อ 8 · SL = P
                            แนวรับ/ต้านกลับตัว · TP = R ต้านถัดไป · ไม่บวกลบ
                            spread
                          </p>
                          <Link
                            to='/entry-rules'
                            className='text-xs underline underline-offset-2'
                          >
                            ดูคำอธิบายกฎ 8 ข้อพร้อมรูป
                          </Link>
                        </div>
                        {SETUP_FIELDS.map((f) => (
                          <div
                            key={f.key}
                            className='flex items-center justify-between gap-3'
                          >
                            <Label
                              htmlFor={`setup-${f.key}`}
                              className='text-xs font-normal'
                            >
                              {f.label}
                            </Label>
                            <Input
                              id={`setup-${f.key}`}
                              type='number'
                              className='h-8 w-20'
                              step={f.step}
                              min={f.min}
                              value={setupSettings.params[f.key]}
                              onChange={(e) => {
                                const v = Number(e.target.value)
                                if (!Number.isFinite(v) || v < f.min) return
                                updateSetupSettings({
                                  params: {
                                    ...setupSettings.params,
                                    [f.key]: v,
                                  },
                                })
                              }}
                            />
                          </div>
                        ))}
                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() =>
                            updateSetupSettings({
                              params: DEFAULT_SETUP_PARAMS,
                            })
                          }
                        >
                          ค่าเริ่มต้น
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-vwap'
                    checked={vwapSettings.show}
                    disabled={!vwapPeriod}
                    onCheckedChange={(v) => updateVwapSettings({ show: v })}
                  />
                  <Label
                    htmlFor='show-vwap'
                    className='text-sm font-normal'
                    title={vwapPeriod ? undefined : 'ไม่มี VWAP บน MN1'}
                  >
                    VWAP
                    {vwapSettings.show && vwapPeriod && (
                      <span className='text-muted-foreground'>
                        {' '}
                        ({VWAP_PERIOD_LABEL[vwapPeriod]})
                      </span>
                    )}
                  </Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        className='size-7'
                        aria-label='ตั้งค่า VWAP'
                      >
                        <SlidersHorizontal className='size-4' />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align='end' className='w-80'>
                      <div className='flex flex-col gap-3'>
                        <div>
                          <p className='text-sm font-medium'>ตั้งค่า VWAP</p>
                          <p className='text-xs text-muted-foreground'>
                            ราคา (H+L+C)/3 ถ่วงด้วย tick volume ของ MT5 ·
                            เริ่มนับใหม่ตามวันที่ของโบรกเกอร์ · เส้น SD =
                            ส่วนเบี่ยงเบนมาตรฐานถ่วง volume
                          </p>
                        </div>
                        <div className='flex flex-col gap-1.5'>
                          <span className='text-xs'>เริ่มนับใหม่ทุก</span>
                          <div className='flex flex-wrap gap-1'>
                            {VWAP_PERIODS.map((p) => (
                              <Chip
                                key={p}
                                active={vwapPeriod === p}
                                disabled={!vwapPeriodsFor(tf).includes(p)}
                                onClick={() =>
                                  updateVwapSettings({ period: p })
                                }
                              >
                                {VWAP_PERIOD_LABEL[p]}
                              </Chip>
                            ))}
                          </div>
                          {vwapPeriod !== vwapSettings.period && (
                            <span className='text-xs text-muted-foreground'>
                              {VWAP_PERIOD_LABEL[vwapSettings.period]}{' '}
                              ใช้ไม่ได้บน {tf} (1 แท่งยาวเท่าช่วงนั้น)
                            </span>
                          )}
                        </div>
                        <div className='flex flex-col gap-1.5'>
                          <span className='text-xs'>
                            เส้น Standard Deviation
                          </span>
                          <div className='flex flex-wrap gap-1'>
                            {VWAP_BANDS.map((b) => (
                              <Chip
                                key={b}
                                active={vwapSettings.bands.includes(b)}
                                onClick={() =>
                                  updateVwapSettings({
                                    bands: vwapSettings.bands.includes(b)
                                      ? vwapSettings.bands.filter(
                                          (x) => x !== b
                                        )
                                      : VWAP_BANDS.filter(
                                          (x) =>
                                            x === b ||
                                            vwapSettings.bands.includes(x)
                                        ),
                                  })
                                }
                              >
                                ±{b} SD
                              </Chip>
                            ))}
                          </div>
                        </div>
                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() =>
                            updateVwapSettings({
                              period: DEFAULT_VWAP_SETTINGS.period,
                              bands: DEFAULT_VWAP_SETTINGS.bands,
                            })
                          }
                        >
                          ค่าเริ่มต้น
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-sd'
                    checked={showSd}
                    onCheckedChange={(v) => {
                      updateSdSettings({ show: v })
                      if (!v) updateFilters({ sdExtremes: [] })
                    }}
                  />
                  <Label htmlFor='show-sd' className='text-sm font-normal'>
                    SD
                    {showSd && (
                      <span className='text-muted-foreground'>
                        {' '}
                        (MA{sdSettings.length})
                      </span>
                    )}
                  </Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant='ghost'
                        size='icon'
                        className='size-7'
                        aria-label='ตั้งค่าเส้น SD'
                      >
                        <SlidersHorizontal className='size-4' />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align='end' className='w-80'>
                      <div className='flex flex-col gap-3'>
                        <div>
                          <p className='text-sm font-medium'>
                            ตั้งค่าเส้น Standard Deviation
                          </p>
                          <p className='text-xs text-muted-foreground'>
                            ค่าเฉลี่ยราคาปิด N แท่ง ± k × SD ของราคาปิด N
                            แท่งเดียวกัน · ตามสถิติ ±1/±2/±3 SD ครอบคลุม
                            68.2/95.4/99.7% · จุดสีส้มบนแท่ง = High/Low ทะลุ ±3
                            SD
                          </p>
                        </div>
                        <div className='flex items-center justify-between gap-3'>
                          <Label
                            htmlFor='sd-length'
                            className='text-xs font-normal'
                          >
                            จำนวนแท่ง (N)
                          </Label>
                          <Input
                            id='sd-length'
                            type='number'
                            className='h-8 w-20'
                            step={1}
                            min={SD_MIN_LENGTH}
                            value={sdSettings.length}
                            onChange={(e) => {
                              const v = Math.round(Number(e.target.value))
                              if (!Number.isFinite(v) || v < SD_MIN_LENGTH)
                                return
                              updateSdSettings({ length: v })
                            }}
                          />
                        </div>
                        <div className='flex flex-col gap-1.5'>
                          <span className='text-xs'>เส้นที่แสดง</span>
                          <div className='flex flex-wrap gap-1'>
                            {SD_BANDS.map((b) => (
                              <Chip
                                key={b}
                                active={sdSettings.bands.includes(b)}
                                onClick={() =>
                                  updateSdSettings({
                                    bands: sdSettings.bands.includes(b)
                                      ? sdSettings.bands.filter((x) => x !== b)
                                      : SD_BANDS.filter(
                                          (x) =>
                                            x === b ||
                                            sdSettings.bands.includes(x)
                                        ),
                                  })
                                }
                              >
                                ±{b} SD
                              </Chip>
                            ))}
                          </div>
                        </div>
                        <Button
                          variant='outline'
                          size='sm'
                          onClick={() =>
                            updateSdSettings({
                              length: DEFAULT_SD_SETTINGS.length,
                              bands: DEFAULT_SD_SETTINGS.bands,
                            })
                          }
                        >
                          ค่าเริ่มต้น
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-round'
                    checked={roundSettings.show}
                    onCheckedChange={(v) => updateRoundSettings({ show: v })}
                  />
                  <Label htmlFor='show-round' className='text-sm font-normal'>
                    Round
                  </Label>
                  <div className='flex gap-1'>
                    {ROUND_STEPS.map((st) => (
                      <Chip
                        key={st}
                        active={roundSettings.show && roundSettings.step === st}
                        onClick={() =>
                          updateRoundSettings({ show: true, step: st })
                        }
                        title={`เส้นทุก $${st}`}
                      >
                        {st}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-projection'
                    checked={showProjection}
                    disabled={!projectionSupported(tf)}
                    onCheckedChange={setShowProjection}
                  />
                  <Label
                    htmlFor='show-projection'
                    className='text-sm font-normal'
                    title={
                      projectionSupported(tf)
                        ? 'เส้นจางล่วงหน้า: ดูว่าเมื่อวานปิดเหนือ High / ใต้ Low ของวันก่อนไหม แล้วให้โอกาสจากสถิติแท่งที่โหลดมา'
                        : 'ไม่มีบน MN1'
                    }
                  >
                    ล่วงหน้า
                  </Label>
                </div>
                {tf === 'D1' && (
                  <div className='flex items-center gap-2'>
                    <Switch
                      id='show-days'
                      checked={dayLabels}
                      onCheckedChange={setDayLabels}
                    />
                    <Label
                      htmlFor='show-days'
                      className='text-sm font-normal'
                      title={`ตัวอักษรวัน (จ อ พ พฤ ศ) ใต้แท่ง D1 เมื่อซูมเข้าไม่เกิน ${DAY_LABEL_MAX_BARS} แท่ง · อา = แท่งสั้นวันอาทิตย์`}
                    >
                      วัน
                    </Label>
                  </div>
                )}
                <div className='flex items-center gap-2'>
                  <Switch
                    id='show-trades'
                    checked={showTrades}
                    onCheckedChange={setShowTrades}
                    disabled={!account}
                  />
                  <Label htmlFor='show-trades' className='text-sm font-normal'>
                    แสดงเทรดของบัญชีนี้
                    {showTrades && account && (
                      <span className='text-muted-foreground'>
                        {' '}
                        ({accountLabel(account)} · {tradeCount} เทรด)
                      </span>
                    )}
                  </Label>
                </div>
                <div className='flex gap-1'>
                  <Chip
                    active={mode === 'thai'}
                    onClick={() => setMode('thai')}
                  >
                    เวลาไทย
                  </Chip>
                  <Chip
                    active={mode === 'server'}
                    onClick={() => setMode('server')}
                    title='เวลาเซิร์ฟเวอร์โบรกเกอร์ เหมือนใน MT5'
                  >
                    เวลา server
                  </Chip>
                </div>
                <Button
                  variant='outline'
                  size='sm'
                  className='h-8'
                  onClick={toggleFull}
                  title={full ? 'ออกจากเต็มจอ (Esc)' : 'แสดงกราฟเต็มจอ'}
                >
                  {full ? (
                    <Minimize2 className='size-4' />
                  ) : (
                    <Maximize2 className='size-4' />
                  )}
                  {full ? 'ย่อ' : 'เต็มจอ'}
                </Button>
              </div>
            </div>
            {symbol && <DrawingToolbar tools={drawingTools} />}
            {candles.isLoading ? (
              <Skeleton
                className={cn('w-full', full ? 'min-h-0 flex-1' : CHART_HEIGHT)}
              />
            ) : candles.isError ? (
              <Alert variant='destructive'>
                <AlertTriangle className='size-4' />
                <AlertTitle>โหลดแท่งเทียนไม่สำเร็จ</AlertTitle>
                <AlertDescription>
                  {describeTradingError(candles.error)}
                </AlertDescription>
              </Alert>
            ) : (
              <div
                className={cn(
                  'relative w-full',
                  full ? 'min-h-0 flex-1' : CHART_HEIGHT
                )}
              >
                <CandleChart
                  rows={rows}
                  tf={tf}
                  digits={digits}
                  point={point}
                  viewKey={`${symbol}-${tf}`}
                  markers={allMarkers}
                  priceLines={setupLines}
                  phases={phases}
                  showPhases={showPhases}
                  vwap={vwap}
                  sd={sd}
                  roundStep={roundSettings.show ? roundSettings.step : null}
                  onRoundStep={setRoundShown}
                  selectedIndex={selected}
                  scrollTo={scrollTo}
                  onSelect={onChartSelect}
                  onVisibleRange={onVisibleRange}
                  dayLabels={dayLabels}
                  projection={projectionPaths}
                  drawing={drawingTools.layer}
                  className='h-full'
                />
                <DrawingSelection tools={drawingTools} />
              </div>
            )}
            {showPhases && (
              <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                {PHASES.map((p) => (
                  <Tooltip key={p}>
                    <TooltipTrigger className='flex cursor-help items-center gap-1.5'>
                      <PhaseSwatch phase={p} />
                      {PHASE_INFO[p].label}
                    </TooltipTrigger>
                    <TooltipContent className='max-w-72'>
                      {PHASE_INFO[p].rule}
                    </TooltipContent>
                  </Tooltip>
                ))}
                <span>· เส้นประ = Equilibrium ของกรอบ</span>
              </div>
            )}
            {projection && (
              <ProjectionLegend
                projection={projection}
                tf={tf}
                digits={digits}
              />
            )}
            {vwap && vwapPeriod && (
              <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                <span className='flex items-center gap-1.5'>
                  <span
                    className='inline-block h-0.5 w-4 rounded'
                    style={{ background: VWAP_COLOR }}
                  />
                  VWAP {VWAP_PERIOD_LABEL[vwapPeriod]}
                  {(() => {
                    const last = vwap.points[vwap.points.length - 1]
                    return last ? ` ${last.vwap.toFixed(digits)}` : ''
                  })()}
                </span>
                {vwap.bands.length > 0 && (
                  <span>
                    เส้นเทา = {vwap.bands.map((b) => `±${b}`).join(', ')} SD
                    {vwap.bands.includes(1) && ' · พื้นจาง = ช่วง ±1 SD'}
                  </span>
                )}
              </div>
            )}
            {(sd || roundSettings.show) && (
              <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                {sd && (
                  <span className='flex items-center gap-1.5'>
                    <span
                      className='inline-block h-0.5 w-4 rounded'
                      style={{ background: SD_COLOR }}
                    />
                    MA{sd.length} {sd.bands.map((b) => `±${b}`).join(', ')} SD ·
                    จุดส้ม = ทะลุ ±3 SD ({sdExtremeCount.up} บน /{' '}
                    {sdExtremeCount.down} ล่าง จาก{' '}
                    {rows.length.toLocaleString('en-US')} แท่ง)
                  </span>
                )}
                {roundSettings.show && (
                  <span className='flex items-center gap-1.5'>
                    <span
                      className='inline-block h-0.5 w-4 rounded'
                      style={{ background: ROUND_COLOR }}
                    />
                    Round ทุก ${roundSettings.step} · x00 หนาสุด, x50 กลาง
                    {roundShown !== null &&
                      roundShown > roundSettings.step &&
                      ` · ซูมออกมาก แสดงทุก $${roundShown}`}
                  </span>
                )}
              </div>
            )}
            {showSetups && (
              <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                <span className='font-medium text-foreground'>แท่งล่าสุด:</span>
                {pendingSetup ? (
                  <>
                    <span
                      className='font-medium'
                      style={{
                        color:
                          pendingSetup.side === 'buy' ? BUY_COLOR : SELL_COLOR,
                      }}
                    >
                      {pendingSetup.side === 'buy' ? 'Buy' : 'Sell'} กำลังก่อตัว
                      ถึงข้อ {pendingSetup.steps.length}/8
                    </span>
                    <span>
                      {pendingSetup.limit !== null
                        ? `· วาง ${pendingSetup.side === 'buy' ? 'Buy' : 'Sell'} Limit ที่ ${pendingSetup.limit.toFixed(digits)} รอราคามาจับ`
                        : `· รอข้อ ${pendingSetup.steps.length + 1} ${
                            SETUP_STEPS[pendingSetup.steps.length][
                              pendingSetup.side
                            ]
                          }`}
                    </span>
                    <span>
                      · T {pendingSetup.level.toFixed(digits)}
                      {pendingSetup.support !== null &&
                        ` · P ${pendingSetup.support.toFixed(digits)}`}{' '}
                      · เหลือ {pendingSetup.barsLeft} แท่งก่อนหมดเวลา
                    </span>
                    {pendingSetups.length > 1 && (
                      <span>
                        · มีอีก {pendingSetups.length - 1} ชุดที่กำลังก่อตัว
                      </span>
                    )}
                    {selectedSetup && (
                      <span>· กดแท่งล่าสุดเพื่อกลับมาดูชุดนี้บนกราฟ</span>
                    )}
                  </>
                ) : (
                  <span>ยังไม่มี setup ที่กำลังก่อตัว</span>
                )}
              </div>
            )}
            {showSetups && activeSetup && (
              <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                <span
                  className='font-medium'
                  style={{
                    color: activeSetup.side === 'buy' ? BUY_COLOR : SELL_COLOR,
                  }}
                >
                  {activeSetup.side === 'buy' ? 'Buy' : 'Sell'} Limit ที่{' '}
                  {activeSetup.entry.toFixed(digits)}
                </span>
                <span>
                  SL {activeSetup.sl.toFixed(digits)} · TP{' '}
                  {activeSetup.tp.toFixed(digits)} ·{' '}
                  {OUTCOME_LABEL[activeSetup.outcome]} (
                  {activeSetup.points >= 0 ? '+' : ''}
                  {activeSetup.points.toFixed(0)} จุด)
                </span>
                <span>
                  ·{' '}
                  {SETUP_STEPS.slice(0, 7)
                    .map((st, k) => `${k + 1} ${st[activeSetup.side]}`)
                    .join(' · ')}
                </span>
                <span>· กดแท่งในช่วงสัญญาณอื่นเพื่อดูเลข 1–7 ของมัน</span>
              </div>
            )}
            <p className='text-xs text-muted-foreground'>
              {isIntraday(tf)
                ? mode === 'thai'
                  ? 'เวลาไทย (GMT+7)'
                  : 'เวลาเซิร์ฟเวอร์โบรกเกอร์'
                : 'แท่ง D1/W1/MN1 ใช้วันที่ตามโบรกเกอร์ เหมือนใน MT5'}{' '}
              · กดแท่งบนกราฟเพื่อดูแถวในตาราง
            </p>
          </CardContent>
        </Card>

        <div className='flex flex-col gap-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='w-20 text-sm text-muted-foreground'>
              ช่วงวันที่
            </span>
            <Input
              type='date'
              aria-label='ตั้งแต่วันที่'
              className='h-8 w-40'
              value={filters.from ?? ''}
              onChange={(e) =>
                updateFilters({ from: e.target.value || undefined })
              }
            />
            <span className='text-muted-foreground'>ถึง</span>
            <Input
              type='date'
              aria-label='ถึงวันที่'
              className='h-8 w-40'
              value={filters.to ?? ''}
              onChange={(e) =>
                updateFilters({ to: e.target.value || undefined })
              }
            />
            <Chip
              active={follow}
              onClick={() => {
                setFollow((v) => !v)
                setPage(0)
              }}
              title='ตารางแสดงเฉพาะแท่งที่เห็นบนกราฟตอนนี้'
            >
              ตามกราฟ
            </Chip>
          </div>
          {isIntraday(tf) && (
            <div className='flex flex-wrap items-center gap-2'>
              <span className='w-20 text-sm text-muted-foreground'>
                Session
              </span>
              {SESSIONS.map((s) => (
                <Chip
                  key={s}
                  active={filters.sessions.includes(s)}
                  onClick={() =>
                    updateFilters({
                      sessions: toggle<Session>(filters.sessions, s),
                    })
                  }
                  title={`ตลาดในกลุ่มนี้เปิดอยู่ตอนแท่งเปิด`}
                >
                  <span
                    className='size-2 rounded-full'
                    style={{ backgroundColor: SESSION_INFO[s].color }}
                  />
                  {SESSION_INFO[s].label}
                </Chip>
              ))}
            </div>
          )}
          <div className='flex flex-wrap items-center gap-2'>
            <span className='w-20 text-sm text-muted-foreground'>แท่ง</span>
            {(['up', 'down'] as Direction[]).map((d) => (
              <Chip
                key={d}
                active={filters.directions.includes(d)}
                onClick={() =>
                  updateFilters({ directions: toggle(filters.directions, d) })
                }
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    d === 'up' ? 'bg-green-600' : 'bg-red-600'
                  )}
                />
                {d === 'up' ? 'เขียว' : 'แดง'}
              </Chip>
            ))}
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='w-20 text-sm text-muted-foreground'>รูปแบบ</span>
            {PATTERNS.map((p) => (
              <Tooltip key={p}>
                <TooltipTrigger asChild>
                  <span>
                    <Chip
                      active={filters.patterns.includes(p)}
                      onClick={() =>
                        updateFilters({
                          patterns: toggle<Pattern>(filters.patterns, p),
                        })
                      }
                    >
                      {PATTERN_INFO[p].label}
                    </Chip>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{PATTERN_INFO[p].rule}</TooltipContent>
              </Tooltip>
            ))}
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='w-20 text-sm text-muted-foreground'>Phase</span>
            {PHASES.map((p) => (
              <Tooltip key={p}>
                <TooltipTrigger asChild>
                  <span>
                    <Chip
                      active={filters.phases?.includes(p) ?? false}
                      onClick={() =>
                        updateFilters({
                          phases: toggle<Phase>(filters.phases ?? [], p),
                        })
                      }
                    >
                      <PhaseSwatch phase={p} />
                      {PHASE_INFO[p].label}
                    </Chip>
                  </span>
                </TooltipTrigger>
                <TooltipContent className='max-w-72'>
                  {PHASE_INFO[p].rule}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
          {showSd && (
            <div className='flex flex-wrap items-center gap-2'>
              <span className='w-20 text-sm text-muted-foreground'>
                เกิน SD
              </span>
              {([1, -1] as const).map((side) => (
                <Chip
                  key={side}
                  active={filters.sdExtremes?.includes(side) ?? false}
                  onClick={() =>
                    updateFilters({
                      sdExtremes: toggle(filters.sdExtremes ?? [], side),
                    })
                  }
                  title={
                    side > 0
                      ? 'High ทะลุ +3 SD ของแท่งนั้น'
                      : 'Low ทะลุ −3 SD ของแท่งนั้น'
                  }
                >
                  <span
                    className='size-2 rounded-full'
                    style={{ backgroundColor: SD_MARKER_COLOR }}
                  />
                  {side > 0 ? 'ทะลุ +3 SD' : 'ทะลุ −3 SD'}
                </Chip>
              ))}
            </div>
          )}
          {showSetups && (
            <div className='flex flex-wrap items-center gap-2'>
              <span className='w-20 text-sm text-muted-foreground'>
                กฎ 8 ข้อ
              </span>
              {(['buy', 'sell'] as SetupSide[]).map((side) => (
                <Chip
                  key={side}
                  active={setupFilter.includes(side)}
                  onClick={() => {
                    setSetupFilter((f) => toggle(f, side))
                    setPage(0)
                  }}
                  title='เฉพาะแท่งที่ครบ 8 ข้อ (แท่งเข้าออเดอร์)'
                >
                  <span
                    className='size-2 rounded-full'
                    style={{
                      backgroundColor: side === 'buy' ? BUY_COLOR : SELL_COLOR,
                    }}
                  />
                  {side === 'buy' ? 'Buy ครบ 8 ข้อ' : 'Sell ครบ 8 ข้อ'}
                </Chip>
              ))}
            </div>
          )}
          {runActiveBars && runRuleIdx >= 0 && (
            <div className='flex flex-wrap items-center gap-2'>
              <span className='w-20 text-sm text-muted-foreground'>
                วิ่ง/กลับตัว
              </span>
              <Chip active onClick={clearRunRule}>
                {ruleLabel(runSettings.rules[runRuleIdx])}
                <X className='size-3.5' />
              </Chip>
            </div>
          )}
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <p className='text-xs text-muted-foreground'>
              หลายตัวเลือกในแถวเดียวกัน = ตรงข้อใดข้อหนึ่ง
            </p>
            <div className='flex gap-2'>
              {hasFilters && (
                <Button
                  variant='ghost'
                  size='sm'
                  onClick={() => {
                    setFilters(EMPTY_FILTERS)
                    setSetupFilter([])
                    if (runActive) clearRunRule()
                    setPage(0)
                  }}
                >
                  <X className='size-4' /> ล้างตัวกรอง
                </Button>
              )}
              <Button
                variant='outline'
                size='sm'
                onClick={downloadCsv}
                disabled={!filtered.length}
              >
                <Download className='size-4' /> Export CSV
              </Button>
            </div>
          </div>
        </div>

        <div className='grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7'>
          <Stat
            label='จำนวนแท่ง'
            value={summary.count.toLocaleString('en-US')}
            tip='จำนวนแท่งที่ตรงกับตัวกรอง'
          />
          <Stat
            label='แท่งเขียว'
            value={fmt(summary.upPct, 1, '%')}
            tip='สัดส่วนแท่งที่ Close สูงกว่า Open'
          />
          <Stat
            label='Range เฉลี่ย'
            value={fmt(summary.avgRange)}
            tip='High − Low เฉลี่ย (points)'
          />
          <Stat
            label='Body เฉลี่ย'
            value={fmt(summary.avgBody)}
            tip='|Close − Open| เฉลี่ย (points)'
          />
          <Stat
            label='ไส้บนเฉลี่ย'
            value={fmt(summary.avgUpperWick)}
            tip='points'
          />
          <Stat
            label='ไส้ล่างเฉลี่ย'
            value={fmt(summary.avgLowerWick)}
            tip='points'
          />
          <Stat
            label='% เปลี่ยนเฉลี่ย'
            value={fmt(summary.avgChangePct, 3, '%')}
            tip='Close เทียบ Close แท่งก่อนหน้า เฉลี่ย'
          />
        </div>

        {showSetups && (
          <div className='grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6'>
            <Stat
              label='สัญญาณกฎ 8 ข้อ'
              value={`${setupSummary.all.count} (B ${setupSummary.buy.count} / S ${setupSummary.sell.count})`}
              tip='จำนวนแท่งเข้าออเดอร์ (ข้อ 8) ที่ตรงกับตัวกรองด้านบน'
            />
            <Stat
              label='ถึง TP ก่อน SL'
              value={fmt(setupSummary.all.winPct, 1, '%')}
              tip={`เฉพาะสัญญาณที่จบแล้ว · Buy ${fmt(setupSummary.buy.winPct, 1, '%')} · Sell ${fmt(setupSummary.sell.winPct, 1, '%')} · แท่งที่แตะทั้ง SL และ TP นับเป็น SL`}
            />
            <Stat
              label='TP / SL / ยังไม่จบ'
              value={`${setupSummary.all.tp} / ${setupSummary.all.sl} / ${setupSummary.all.open}`}
              tip='ยังไม่จบ = ราคายังไม่แตะ SL หรือ TP'
            />
            <Stat
              label='กำไรเฉลี่ยต่อไม้'
              value={fmt(setupSummary.all.avgWin, 0, ' จุด')}
              tip='ระยะจากจุดเข้าถึง TP เฉลี่ย (points)'
            />
            <Stat
              label='ขาดทุนเฉลี่ยต่อไม้'
              value={fmt(setupSummary.all.avgLoss, 0, ' จุด')}
              tip='ระยะจากจุดเข้าถึง SL เฉลี่ย (points)'
            />
            <Stat
              label='รวม'
              value={`${setupSummary.all.totalPoints >= 0 ? '+' : ''}${setupSummary.all.totalPoints.toFixed(0)} จุด`}
              tip='ผลรวม points ของสัญญาณที่จบแล้ว ถ้าเข้าทุกสัญญาณด้วย lot เท่ากัน'
            />
          </div>
        )}

        <CandleTable
          rows={filtered}
          setupAt={showSetups ? setupAt : undefined}
          showSd={showSd}
          tf={tf}
          mode={mode}
          digits={digits}
          page={page}
          onPage={setPage}
          selectedIndex={selected}
          onRowClick={onRowClick}
        />
      </Main>

      <PriceSourceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        source={source.data ?? null}
        accounts={accounts.data ?? []}
      />
    </>
  )
}

const UP_FADED = 'rgba(22, 163, 74, 0.6)'
const DOWN_FADED = 'rgba(220, 38, 38, 0.6)'

const BIAS_TEXT = {
  up: 'ปิดเหนือ High ของช่วงก่อนหน้า → bias ขึ้น',
  down: 'ปิดใต้ Low ของช่วงก่อนหน้า → bias ลง',
  none: 'ปิดอยู่ในกรอบของช่วงก่อนหน้า → ไม่มี bias',
} as const

function ProjectionLegend({
  projection,
  tf,
  digits,
}: {
  projection: Projection
  tf: Timeframe
  digits: number
}) {
  const { bias, odds, up, down } = projection
  const unit = tf === 'W1' ? 'สัปดาห์' : 'วัน'
  const pct = (p: number) => `${Math.round(p * 100)}%`
  const color =
    bias === 'up' ? UP_FADED : bias === 'down' ? DOWN_FADED : undefined
  return (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
      <span className='flex items-center gap-1.5'>
        <span
          className='inline-block h-0.5 w-4 rounded border-t border-dashed'
          style={{ borderColor: color ?? 'currentColor' }}
        />
        ล่วงหน้า: {unit}ล่าสุดที่จบแล้ว{BIAS_TEXT[bias]}
      </span>
      <span>
        {unit}
        {projection.current.high === null ? 'ถัดไป' : 'นี้'}ทำ High ใหม่ (เกิน{' '}
        {up.level.toFixed(digits)}){' '}
        <b className='text-foreground'>{pct(odds.breakHigh)}</b>
        {up.hit && ' ✓ ถึงแล้ว'} · ทำ Low ใหม่ (ต่ำกว่า{' '}
        {down.level.toFixed(digits)}){' '}
        <b className='text-foreground'>{pct(odds.breakLow)}</b>
        {down.hit && ' ✓ ถึงแล้ว'}
      </span>
      <span>
        จาก {odds.n.toLocaleString('en-US')} ครั้งในข้อมูลที่โหลด · เส้นจางกว่า
        = โอกาสน้อยกว่า · เป็นสถิติ ไม่ใช่คำทำนาย
      </span>
    </div>
  )
}
