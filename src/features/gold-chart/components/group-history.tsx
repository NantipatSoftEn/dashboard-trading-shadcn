import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { type Group } from '../lib/groups'
import { type PhaseBar, phaseColor } from '../lib/phases'
import { PHASE_FILTER_LABEL, phaseKey } from '../lib/stats-scope'
import { PhaseChip } from './phase-chip'

const PAGE = 12
const UP = '#16a34a'
const DOWN = '#dc2626'
const FIRST_LINE = '#6366f1'

const n = (v: number) => Math.round(v).toLocaleString('en-US')

export type GroupFilter = {
  id: string
  label: string
  keep: (g: Group) => boolean
}

function Candle({
  cx,
  body,
  y,
  o,
  h,
  l,
  c,
}: {
  cx: number
  body: number
  y: (p: number) => number
  o: number
  h: number
  l: number
  c: number
}) {
  const color = c >= o ? UP : DOWN
  const top = y(Math.max(o, c))
  const bottom = y(Math.min(o, c))
  return (
    <g>
      <line
        x1={cx}
        x2={cx}
        y1={y(h)}
        y2={y(l)}
        stroke={color}
        strokeWidth={1}
      />
      <rect
        x={cx - body / 2}
        y={top}
        width={body}
        height={Math.max(1, bottom - top)}
        fill={color}
      />
    </g>
  )
}

/** One slot per small bar (missing ones left empty), a gap, then the summary bar. */
function GroupCandles({
  group,
  slotLabels,
  summaryLabel,
  phaseOf,
}: {
  group: Group
  slotLabels: string[]
  summaryLabel: string
  phaseOf?: (index: number) => PhaseBar | null
}) {
  const W = 240
  const H = 150
  const top = 14
  // Room for the L tag under the lowest wick, above the slot labels
  const bottom = 28
  const slot = 160 / group.slots
  const sumX = 184
  const span = group.high - group.low || 1
  const y = (p: number) => top + ((group.high - p) / span) * (H - top - bottom)
  const slotX = (s: number) => s * slot + slot / 2
  const lastX = slotX(group.bars[group.bars.length - 1].slot)
  const label = slot < 30 ? 9 : 10

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className='h-36 w-full'
      role='img'
      aria-label={`แท่งย่อยและแท่ง ${summaryLabel} สรุป`}
    >
      <rect
        x={sumX - 6}
        y={0}
        width={W - sumX + 6}
        height={H}
        className='fill-muted/60'
      />
      {group.firstHigh !== null &&
        group.firstLow !== null &&
        [group.firstHigh, group.firstLow].map((p, i) => (
          <line
            key={i}
            x1={slotX(0) - 8}
            x2={lastX + 8}
            y1={y(p)}
            y2={y(p)}
            stroke={FIRST_LINE}
            strokeDasharray='3 3'
            strokeWidth={1}
          />
        ))}
      {group.bars.map((b) => {
        const cx = slotX(b.slot)
        const phase = phaseOf?.(b.index) ?? null
        return (
          <g key={b.index}>
            {phase && (
              <rect
                x={cx - slot * 0.4}
                y={0}
                width={slot * 0.8}
                height={4}
                rx={1}
                fill={phaseColor(phase)}
              >
                <title>{PHASE_FILTER_LABEL[phaseKey(phase)]}</title>
              </rect>
            )}
            <Candle
              cx={cx}
              body={slot * 0.55}
              y={y}
              o={b.open}
              h={b.high}
              l={b.low}
              c={b.close}
            />
            {b.slot === group.highSlot && (
              <text
                x={cx}
                y={y(b.high) - 3}
                textAnchor='middle'
                fontSize={9}
                fontWeight={700}
                fill={UP}
              >
                H
              </text>
            )}
            {b.slot === group.lowSlot && (
              <text
                x={cx}
                y={y(b.low) + 10}
                textAnchor='middle'
                fontSize={9}
                fontWeight={700}
                fill={DOWN}
              >
                L
              </text>
            )}
          </g>
        )
      })}
      {slotLabels.map((t, s) => (
        <text
          key={s}
          x={slotX(s)}
          y={H - 3}
          textAnchor='middle'
          fontSize={label}
          className='fill-muted-foreground'
        >
          {t}
        </text>
      ))}
      <Candle
        cx={(sumX + W) / 2}
        body={22}
        y={y}
        o={group.open}
        h={group.high}
        l={group.low}
        c={group.close}
      />
      <text
        x={(sumX + W) / 2}
        y={H - 3}
        textAnchor='middle'
        fontSize={10}
        fontWeight={600}
        className='fill-muted-foreground'
      >
        {summaryLabel}
      </text>
    </svg>
  )
}

/**
 * History cards, one per group (a week of D1, a day of H4), newest first: the small bars
 * at their slots and the summary bar beside them, on one price scale.
 */
export function GroupHistory({
  title,
  unit,
  groups,
  filters,
  slotLabels,
  summaryLabel,
  dateLabel,
  incompleteLabel,
  legend,
  onPick,
  phaseOf,
  phasePrefix,
}: {
  title: string
  /** Counted thing, e.g. สัปดาห์ / วัน */
  unit: string
  /** Oldest first */
  groups: Group[]
  /** The first one shows everything */
  filters: GroupFilter[]
  slotLabels: string[]
  summaryLabel: string
  dateLabel: (g: Group) => string
  /** Tag of a group missing slots; latest = the newest group of all */
  incompleteLabel: (g: Group, latest: boolean) => string
  legend: string
  onPick: (g: Group) => void
  /** Phase each small bar is counted under; drawn as a strip above it */
  phaseOf?: (index: number) => PhaseBar | null
  /** Text before the group's phase (its first bar's), e.g. "เปิดสัปดาห์ " */
  phasePrefix?: string
}) {
  const [filter, setFilter] = useState(filters[0].id)
  const [page, setPage] = useState(0)
  const list = useMemo(() => {
    const keep = (filters.find((f) => f.id === filter) ?? filters[0]).keep
    return groups.filter(keep).reverse()
  }, [groups, filters, filter])
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const current = Math.min(page, pages - 1)
  const shown = list.slice(current * PAGE, current * PAGE + PAGE)
  const latest = groups[groups.length - 1]?.start

  return (
    <div className='flex flex-col gap-3 border-t pt-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h4 className='text-sm font-semibold'>
          {title}{' '}
          <span className='font-normal text-muted-foreground'>
            ({n(list.length)} {unit})
          </span>
        </h4>
        <div className='flex flex-wrap gap-2'>
          {filters.map((f) => (
            <Button
              key={f.id}
              type='button'
              size='sm'
              variant={filter === f.id ? 'default' : 'outline'}
              aria-pressed={filter === f.id}
              className='h-7 px-2.5 text-xs'
              onClick={() => {
                setFilter(f.id)
                setPage(0)
              }}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          ไม่มี{unit}ที่ตรงเงื่อนไข
        </p>
      ) : (
        <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
          {shown.map((g) => {
            const up = g.dir > 0
            const down = g.dir < 0
            return (
              <button
                key={g.start}
                type='button'
                onClick={() => onPick(g)}
                className='flex flex-col gap-1 rounded-lg border p-2 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                title='ดูบนกราฟ'
              >
                <div className='flex items-start justify-between gap-2'>
                  <div>
                    <div className='text-sm font-medium'>{dateLabel(g)}</div>
                    <div className='text-xs text-muted-foreground tabular-nums'>
                      {summaryLabel} {n(g.range)} จุด ·{' '}
                      <span
                        className={
                          up ? 'text-green-600' : down ? 'text-red-600' : ''
                        }
                      >
                        {g.changePct >= 0 ? '+' : ''}
                        {g.changePct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
                      up
                        ? 'bg-green-600/15 text-green-700 dark:text-green-400'
                        : down
                          ? 'bg-red-600/15 text-red-700 dark:text-red-400'
                          : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {up ? '▲ ขึ้น' : down ? '▼ ลง' : 'ทรงตัว'}
                  </span>
                </div>
                {phaseOf && (
                  <PhaseChip
                    phase={phaseOf(g.bars[0].index)}
                    prefix={phasePrefix}
                    className='self-start'
                  />
                )}
                <GroupCandles
                  group={g}
                  slotLabels={slotLabels}
                  summaryLabel={summaryLabel}
                  phaseOf={phaseOf}
                />
                {!g.complete && (
                  <div className='text-xs text-amber-600'>
                    {incompleteLabel(g, g.start === latest)}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}
      <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
        <span>{legend}</span>
        {pages > 1 && (
          <div className='flex items-center gap-1'>
            <Button
              variant='outline'
              size='icon'
              className='size-7'
              aria-label='หน้าก่อน'
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft className='size-4' />
            </Button>
            <span className='tabular-nums'>
              {current + 1} / {pages}
            </span>
            <Button
              variant='outline'
              size='icon'
              className='size-7'
              aria-label='หน้าถัดไป'
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight className='size-4' />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
