import { Fragment } from 'react'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  type DayGroup,
  type EconomicEvent,
  EVENT_TYPE_HOLIDAY,
  formatValue,
  IMPORTANCE_OPTIONS,
  impactClass,
  isAwaitingResult,
  thaiDateKey,
  THAI_TZ,
} from '../lib/events'
import { explainEvent } from '../lib/explanations'

const dayHeading = new Intl.DateTimeFormat('th-TH', {
  timeZone: THAI_TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: THAI_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const nowFmt = timeFmt

function ImportanceDot({ ev }: { ev: EconomicEvent }) {
  if (ev.event_type === EVENT_TYPE_HOLIDAY) {
    return <span className='text-xs text-muted-foreground'>หยุด</span>
  }
  const opt = IMPORTANCE_OPTIONS.find((o) => o.value === ev.importance)
  return (
    <span className='flex items-center gap-0.5' title={opt?.label ?? 'ไม่ระบุ'}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn(
            'h-3 w-1.5 rounded-sm',
            i <= ev.importance ? (opt?.dot ?? 'bg-zinc-300') : 'bg-muted'
          )}
        />
      ))}
    </span>
  )
}

function EventName({ ev }: { ev: EconomicEvent }) {
  const explanation =
    ev.importance === 3 ? explainEvent(ev.event_name, ev.currency) : null
  const name = (
    <span
      className={cn(
        'leading-snug',
        ev.importance === 3 && 'font-semibold',
        ev.event_type === EVENT_TYPE_HOLIDAY && 'text-muted-foreground'
      )}
    >
      {ev.event_name}
    </span>
  )
  if (!explanation) return name
  return (
    <Popover>
      <PopoverTrigger className='inline-flex items-start gap-1 text-start hover:underline'>
        {name}
        <Info className='mt-0.5 size-3.5 shrink-0 text-muted-foreground' />
      </PopoverTrigger>
      <PopoverContent className='w-80 text-sm leading-relaxed'>
        <div className='mb-1 font-semibold'>{ev.event_name}</div>
        {explanation}
      </PopoverContent>
    </Popover>
  )
}

function Figure({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('text-end tabular-nums', className)}>
      <div className='text-[11px] text-muted-foreground md:hidden'>{label}</div>
      {children}
    </div>
  )
}

function EventRow({ ev, now }: { ev: EconomicEvent; now: Date }) {
  const past = Date.parse(ev.time_utc) <= now.getTime()
  const awaiting = isAwaitingResult(ev, now)
  const prevText = formatValue(ev.previous, ev)
  const revised =
    ev.revised_previous !== null && ev.revised_previous !== ev.previous
      ? formatValue(ev.revised_previous, ev)
      : null
  return (
    <div
      className={cn(
        'grid grid-cols-[3.25rem_3.5rem_1fr] items-center gap-x-3 gap-y-1 px-3 py-2 md:grid-cols-[3.25rem_3.5rem_1.75rem_1fr_6rem_6rem_6rem]',
        past && 'opacity-80'
      )}
    >
      <div className='text-sm text-muted-foreground tabular-nums'>
        {timeFmt.format(new Date(ev.time_utc))}
      </div>
      <div className='flex items-center gap-1.5'>
        <span className='text-sm font-medium'>{ev.currency}</span>
        <span className='md:hidden'>
          <ImportanceDot ev={ev} />
        </span>
      </div>
      <div className='hidden md:block'>
        <ImportanceDot ev={ev} />
      </div>
      <div className='min-w-0 text-sm'>
        <EventName ev={ev} />
      </div>
      {ev.event_type !== EVENT_TYPE_HOLIDAY && (
        <div className='col-span-3 grid grid-cols-3 gap-3 ps-[6.75rem] md:col-span-3 md:ps-0'>
          <Figure label='Actual'>
            {awaiting ? (
              <Badge variant='outline' className='text-amber-600'>
                รอผล
              </Badge>
            ) : (
              <span
                className={cn('text-sm font-semibold', impactClass(ev.impact))}
              >
                {formatValue(ev.actual, ev)}
              </span>
            )}
          </Figure>
          <Figure label='Forecast' className='text-sm'>
            {formatValue(ev.forecast, ev)}
          </Figure>
          <Figure label='Previous' className='text-sm text-muted-foreground'>
            {revised ? (
              <span title={`ปรับจาก ${prevText}`}>
                {revised}
                <span className='ms-0.5 text-amber-600'>*</span>
              </span>
            ) : (
              prevText
            )}
          </Figure>
        </div>
      )}
    </div>
  )
}

function NowLine({ now }: { now: Date }) {
  return (
    <div
      id='economic-now'
      className='flex scroll-mt-24 items-center gap-2 px-3'
    >
      <span className='text-xs font-semibold text-red-600 tabular-nums'>
        ตอนนี้ {nowFmt.format(now)}
      </span>
      <span className='h-px flex-1 bg-red-600' />
    </div>
  )
}

/** Events grouped by Thai day, with a red "now" line in today's group. */
export function EventList({ groups, now }: { groups: DayGroup[]; now: Date }) {
  const todayKey = thaiDateKey(now)
  return (
    <div className='flex flex-col gap-4'>
      <div className='hidden grid-cols-[3.25rem_3.5rem_1.75rem_1fr_6rem_6rem_6rem] gap-x-3 px-3 text-xs text-muted-foreground md:grid'>
        <span>เวลา</span>
        <span>สกุลเงิน</span>
        <span />
        <span>ข่าว</span>
        <span className='text-end'>Actual</span>
        <span className='text-end'>Forecast</span>
        <span className='text-end'>Previous</span>
      </div>
      {groups.map((g) => {
        const isToday = g.key === todayKey
        const nowIndex = isToday
          ? g.events.findIndex((e) => Date.parse(e.time_utc) > now.getTime())
          : -2
        return (
          <section
            key={g.key}
            id={isToday ? 'economic-today' : undefined}
            className='scroll-mt-24 overflow-hidden rounded-lg border'
          >
            <h3
              className={cn(
                'border-b bg-muted/50 px-3 py-2 text-sm font-semibold',
                isToday && 'bg-primary/10'
              )}
            >
              {dayHeading.format(g.date)}
              {isToday && (
                <Badge className='ms-2' variant='secondary'>
                  วันนี้
                </Badge>
              )}
            </h3>
            <div className='divide-y'>
              {g.events.map((ev, i) => (
                <Fragment key={ev.value_id}>
                  {i === nowIndex && <NowLine now={now} />}
                  <EventRow ev={ev} now={now} />
                </Fragment>
              ))}
              {isToday && nowIndex === -1 && <NowLine now={now} />}
            </div>
          </section>
        )
      })}
    </div>
  )
}
