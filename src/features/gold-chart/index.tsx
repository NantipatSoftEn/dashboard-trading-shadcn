import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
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
import { CandleChart, type ChartMarker } from './components/candle-chart'
import { CandleTable, PAGE_SIZE } from './components/candle-table'
import { PriceSourceDialog } from './components/price-source-dialog'
import { useCandles, usePriceSource } from './data/queries'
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

/** Most of the window, but never squashed on short screens */
const CHART_HEIGHT = 'h-[calc(100svh-16rem)] min-h-[480px]'

const route = getRouteApi('/_authenticated/gold-chart/')

const EMPTY_FILTERS: CandleFilters = {
  sessions: [],
  patterns: [],
  directions: [],
  phases: [],
}

const PHASE_STORAGE_KEY = 'gold-chart.price-delivery'

type PhaseSettings = { show: boolean; params: PhaseParams }

function loadPhaseSettings(): PhaseSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(PHASE_STORAGE_KEY) ?? '{}')
    return {
      show: saved.show ?? true,
      params: { ...DEFAULT_PHASE_PARAMS, ...saved.params },
    }
  } catch {
    return { show: true, params: DEFAULT_PHASE_PARAMS }
  }
}

const PARAM_FIELDS: {
  key: keyof PhaseParams
  label: string
  step: number
  min: number
}[] = [
  {
    key: 'consMinBars',
    label: 'Consolidation: จำนวนแท่งขั้นต่ำ',
    step: 1,
    min: 2,
  },
  {
    key: 'consMaxAtr',
    label: 'Consolidation: กรอบไม่เกิน (× ATR)',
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
  children,
}: {
  active: boolean
  onClick: () => void
  title?: string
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
  const candles = useCandles(symbol, tf, {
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

  const setTf = (next: Timeframe) => {
    setSelected(null)
    setPage(0)
    setVisible(null)
    navigate({
      search: { tf: next === DEFAULT_TIMEFRAME ? undefined : next },
    })
  }

  const phases = useMemo(
    () => detectPhases(candles.data ?? [], phaseSettings.params),
    [candles.data, phaseSettings.params]
  )
  const rows = useMemo(
    () => buildRows(candles.data ?? [], tf, point, mode, phases.bars),
    [candles.data, tf, point, mode, phases]
  )

  // Newest first, as a table of history usually reads
  const filtered = useMemo(
    () =>
      filterRows(rows, {
        ...filters,
        sessions: isIntraday(tf) ? filters.sessions : [],
        indexRange: follow && visible ? visible : undefined,
      }).reverse(),
    [rows, filters, follow, visible, tf]
  )
  const summary = useMemo(() => summarize(filtered), [filtered])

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

  const downloadCsv = () => {
    const csv = toCsv([...filtered].reverse(), digits, mode)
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

        <Card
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
              <CandleChart
                rows={rows}
                tf={tf}
                digits={digits}
                point={point}
                viewKey={`${symbol}-${tf}`}
                markers={markers}
                phases={phases}
                showPhases={showPhases}
                selectedIndex={selected}
                scrollTo={scrollTo}
                onSelect={onChartSelect}
                onVisibleRange={onVisibleRange}
                className={full ? 'min-h-0 flex-1' : CHART_HEIGHT}
              />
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

        <CandleTable
          rows={filtered}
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
