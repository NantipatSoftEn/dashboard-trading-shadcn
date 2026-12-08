import { useEffect, useRef, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { useNow } from '@/features/market-hours/lib/use-now'
import { describeTradingError } from '@/features/trades/data/queries'
import { EventList } from './components/event-list'
import {
  useCalendarStatus,
  useNextHighImpact,
  useWeekEvents,
} from './data/queries'
import {
  CURRENCIES,
  DEFAULT_CURRENCIES,
  type EconomicEvent,
  DEFAULT_IMPORTANCE,
  formatCountdown,
  formatValue,
  groupByThaiDay,
  IMPORTANCE_OPTIONS,
  isValidWeekKey,
  matchesFilters,
  parseList,
  shiftWeek,
  STALE_AFTER_MS,
  THAI_TZ,
  weekRange,
  weekStartKey,
} from './lib/events'

const route = getRouteApi('/_authenticated/economic-calendar/')
const STORAGE_KEY = 'economic-calendar-filters'

type StoredFilters = { imp?: string; cur?: string }

function readStored(): StoredFilters {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

const rangeFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  day: 'numeric',
  month: 'short',
})
const yearFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  year: 'numeric',
})
const updatedFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const nextFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type='button'
      size='sm'
      variant={active ? 'default' : 'outline'}
      aria-pressed={active}
      onClick={onClick}
      className='h-8 px-3'
    >
      {children}
    </Button>
  )
}

export function EconomicCalendar() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const now = useNow(30_000)

  const [stored] = useState(readStored)
  const thisWeek = weekStartKey(now)
  const week = isValidWeekKey(search.week)
    ? weekStartKey(new Date(`${search.week}T12:00:00+07:00`))
    : thisWeek
  const importance = (
    parseList(search.imp ?? stored.imp)?.map(Number) ?? DEFAULT_IMPORTANCE
  ).filter((n) => [1, 2, 3].includes(n))
  const currencies = (
    parseList(search.cur ?? stored.cur) ?? DEFAULT_CURRENCIES
  ).filter((c) => (CURRENCIES as readonly string[]).includes(c))

  const setFilters = (next: { imp?: number[]; cur?: string[] }) => {
    const imp = (next.imp ?? importance).slice().sort().join(',')
    const cur = (next.cur ?? currencies).join(',')
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ imp, cur }))
    navigate({ search: (prev) => ({ ...prev, imp, cur }), replace: true })
  }
  const setWeek = (key: string) =>
    navigate({
      search: (prev) => ({
        ...prev,
        week: key === thisWeek ? undefined : key,
      }),
    })

  const { from, to } = weekRange(week)
  const events = useWeekEvents(from, to)
  const status = useCalendarStatus()
  const next = useNextHighImpact(currencies)

  const groups = groupByThaiDay(
    (events.data ?? []).filter((e) => matchesFilters(e, importance, currencies))
  )

  // Jump to "now" once, when this week's events first show up.
  const scrolled = useRef(false)
  useEffect(() => {
    if (scrolled.current || week !== thisWeek || !groups.length) return
    scrolled.current = true
    const el =
      document.getElementById('economic-now') ??
      document.getElementById('economic-today')
    el?.scrollIntoView({ block: 'center' })
  }, [groups, week, thisWeek])

  const exportedAt = status.data?.exported_at
    ? new Date(status.data.exported_at)
    : null
  const stale =
    status.isSuccess &&
    (!exportedAt || now.getTime() - exportedAt.getTime() > STALE_AFTER_MS)

  const lastDay = new Date(to.getTime() - 1)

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
            <h2 className='text-2xl font-bold tracking-tight'>ปฏิทินข่าว</h2>
            <p className='text-sm text-muted-foreground'>
              ข่าวเศรษฐกิจจากปฏิทินของ MT5 เวลาไทย (GMT+7)
            </p>
          </div>
          <p className='text-xs text-muted-foreground'>
            อัปเดตล่าสุด{' '}
            {exportedAt ? updatedFmt.format(exportedAt) + ' น.' : '—'}
          </p>
        </div>

        {stale && (
          <Alert className='border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'>
            <AlertTriangle className='size-4' />
            <AlertTitle>
              {exportedAt
                ? 'ปฏิทินข่าวไม่ได้อัปเดตเกิน 1 ชั่วโมง'
                : 'ยังไม่มีข้อมูลปฏิทินข่าว'}
            </AlertTitle>
            <AlertDescription className='text-amber-900/80 dark:text-amber-200/80'>
              คอมที่รัน mt5-sync อาจปิดอยู่ หรือยังไม่ได้เปิด Service
              EconomicCalendarExport ใน MT5 (ดู mt5-sync/README.md ขั้นที่ 8)
            </AlertDescription>
          </Alert>
        )}

        <NextEventCard
          now={now}
          loading={next.isLoading}
          event={next.data ?? null}
        />

        <div className='flex flex-col gap-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='w-20 text-sm text-muted-foreground'>
              ความสำคัญ
            </span>
            {IMPORTANCE_OPTIONS.map((o) => {
              const active = importance.includes(o.value)
              return (
                <Chip
                  key={o.value}
                  active={active}
                  onClick={() =>
                    setFilters({
                      imp: active
                        ? importance.filter((v) => v !== o.value)
                        : [...importance, o.value],
                    })
                  }
                >
                  <span className={cn('size-2 rounded-full', o.dot)} />
                  {o.label}
                </Chip>
              )
            })}
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='w-20 text-sm text-muted-foreground'>สกุลเงิน</span>
            {CURRENCIES.map((c) => {
              const active = currencies.includes(c)
              return (
                <Chip
                  key={c}
                  active={active}
                  onClick={() =>
                    setFilters({
                      cur: active
                        ? currencies.filter((v) => v !== c)
                        : CURRENCIES.filter(
                            (x) => x === c || currencies.includes(x)
                          ),
                    })
                  }
                >
                  {c}
                </Chip>
              )
            })}
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => setWeek(shiftWeek(week, -1))}
            >
              <ChevronLeft /> สัปดาห์ก่อน
            </Button>
            <Button
              variant={week === thisWeek ? 'secondary' : 'outline'}
              size='sm'
              onClick={() => {
                scrolled.current = false
                setWeek(thisWeek)
                if (week === thisWeek) {
                  const el =
                    document.getElementById('economic-now') ??
                    document.getElementById('economic-today')
                  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                }
              }}
            >
              วันนี้
            </Button>
            <Button
              variant='outline'
              size='sm'
              onClick={() => setWeek(shiftWeek(week, 1))}
            >
              สัปดาห์หน้า <ChevronRight />
            </Button>
            <span className='ms-1 text-sm font-medium'>
              {rangeFmt.format(from)} – {rangeFmt.format(lastDay)}{' '}
              {yearFmt.format(lastDay)}
            </span>
          </div>
        </div>

        {events.isError ? (
          <p className='text-sm text-destructive'>
            {describeTradingError(events.error)}
          </p>
        ) : events.isLoading ? (
          <div className='flex flex-col gap-2'>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className='h-10 w-full' />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <p className='rounded-lg border p-6 text-center text-sm text-muted-foreground'>
            {events.data?.length
              ? 'ไม่มีข่าวตามตัวกรองในสัปดาห์นี้'
              : 'ยังไม่มีข่าวของสัปดาห์นี้ (MT5 ส่งข่าวมาให้ 7 วันย้อนหลังถึง 14 วันข้างหน้า)'}
          </p>
        ) : (
          <EventList groups={groups} now={now} />
        )}
      </Main>
    </>
  )
}

function NextEventCard({
  now,
  loading,
  event,
}: {
  now: Date
  loading: boolean
  event: EconomicEvent | null
}) {
  if (loading) return <Skeleton className='h-20 w-full' />
  return (
    <Card className='gap-0 border-red-600/30 py-4'>
      <CardContent className='flex flex-wrap items-center justify-between gap-3'>
        <div className='min-w-0'>
          <div className='text-xs text-muted-foreground'>
            ข่าวแรงถัดไป (ความสำคัญสูง ตามสกุลเงินที่เลือก)
          </div>
          {event ? (
            <div className='truncate text-lg font-semibold'>
              <span className='me-2 rounded bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white'>
                {event.currency}
              </span>
              {event.event_name}
            </div>
          ) : (
            <div className='text-lg font-semibold text-muted-foreground'>
              ไม่มีข่าวแรงในข้อมูลที่มีตอนนี้
            </div>
          )}
          {event && (
            <div className='text-sm text-muted-foreground'>
              {nextFmt.format(new Date(event.time_utc))} น.
              {event.forecast !== null &&
                ` · Forecast ${formatValue(event.forecast, event)}`}
              {event.previous !== null &&
                ` · Previous ${formatValue(event.previous, event)}`}
            </div>
          )}
        </div>
        {event && (
          <div className='text-end'>
            <div className='text-xs text-muted-foreground'>อีก</div>
            <div className='text-2xl font-bold text-red-600 tabular-nums'>
              {formatCountdown(Date.parse(event.time_utc) - now.getTime())}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
