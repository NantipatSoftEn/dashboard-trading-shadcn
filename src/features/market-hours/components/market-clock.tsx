import { Card, CardContent } from '@/components/ui/card'
import { thaiDate, thaiTime } from '../lib/format'
import {
  formatCountdown,
  MARKETS,
  marketWindows,
  type MarketStatus,
  thaiMinutes,
} from '../lib/markets'

const SIZE = 380
const C = SIZE / 2
const RING_OUTER = 148
const RING_WIDTH = 11
const RING_GAP = 3
const HOUR = 3_600_000

/** Angle in degrees for minutes after Thai midnight: 00:00 at the top, clockwise. */
const angle = (minutes: number) => (minutes / 1440) * 360

function point(r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return [C + r * Math.cos(rad), C + r * Math.sin(rad)] as const
}

function arcPath(r: number, from: number, to: number) {
  let sweep = to - from
  if (sweep < 0) sweep += 360
  const [x1, y1] = point(r, from)
  const [x2, y2] = point(r, from + sweep)
  return `M ${x1} ${y1} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x2} ${y2}`
}

type MarketClockProps = { now: Date; statuses: MarketStatus[] }

/**
 * 24-hour dial in Thai time. Each ring is a market; the coloured arc is when it is open
 * within 12 hours either side of now (the part already gone is faded). The hand is now.
 */
export function MarketClock({ now, statuses }: MarketClockProps) {
  const from = new Date(now.getTime() - 12 * HOUR)
  const to = new Date(now.getTime() + 12 * HOUR)
  const nowAngle = angle(thaiMinutes(now))
  const openNow = statuses.filter((s) => s.open)
  const nextOpen = statuses
    .filter((s) => !s.open)
    .sort((a, b) => a.nextChange.getTime() - b.nextChange.getTime())[0]

  return (
    <Card>
      <CardContent className='flex flex-col items-center gap-6 lg:flex-row lg:items-center lg:justify-center lg:gap-12'>
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className='w-full max-w-[420px]'
          role='img'
          aria-label={`นาฬิกาเวลาตลาด ตอนนี้ ${thaiTime.format(now)} น.`}
        >
          {/* hour labels and ticks */}
          {Array.from({ length: 24 }, (_, hr) => {
            const deg = hr * 15
            const [tx, ty] = point(RING_OUTER + 22, deg)
            const [a1, b1] = point(RING_OUTER + 8, deg)
            const [a2, b2] = point(RING_OUTER + (hr % 3 === 0 ? 14 : 11), deg)
            return (
              <g key={hr}>
                <line
                  x1={a1}
                  y1={b1}
                  x2={a2}
                  y2={b2}
                  className='stroke-muted-foreground/50'
                  strokeWidth={hr % 3 === 0 ? 1.5 : 1}
                />
                <text
                  x={tx}
                  y={ty}
                  textAnchor='middle'
                  dominantBaseline='central'
                  className={
                    hr % 3 === 0
                      ? 'fill-foreground text-[11px] font-semibold'
                      : 'fill-muted-foreground text-[9px]'
                  }
                >
                  {String(hr).padStart(2, '0')}
                </text>
              </g>
            )
          })}

          {/* one ring per market */}
          {MARKETS.map((market, i) => {
            const r = RING_OUTER - i * (RING_WIDTH + RING_GAP)
            const arcs = marketWindows(market, from, to).flatMap((w) => {
              const open = Math.max(w.open.getTime(), from.getTime())
              const close = Math.min(w.close.getTime(), to.getTime())
              const parts: { a: number; b: number; past: boolean }[] = []
              const cut = Math.min(Math.max(now.getTime(), open), close)
              if (cut > open) parts.push({ a: open, b: cut, past: true })
              if (close > cut) parts.push({ a: cut, b: close, past: false })
              return parts
            })
            return (
              <g key={market.id}>
                <circle
                  cx={C}
                  cy={C}
                  r={r}
                  fill='none'
                  className='stroke-muted'
                  strokeWidth={RING_WIDTH}
                />
                {arcs.map((p, k) => (
                  <path
                    key={k}
                    d={arcPath(
                      r,
                      angle(thaiMinutes(new Date(p.a))),
                      angle(thaiMinutes(new Date(p.b)))
                    )}
                    fill='none'
                    stroke={market.color}
                    strokeWidth={RING_WIDTH}
                    opacity={p.past ? 0.3 : 1}
                  >
                    <title>{market.name}</title>
                  </path>
                ))}
              </g>
            )
          })}

          {/* hand */}
          {(() => {
            const innerR = RING_OUTER - 6 * (RING_WIDTH + RING_GAP) - RING_WIDTH
            const [x1, y1] = point(innerR, nowAngle)
            const [x2, y2] = point(RING_OUTER + 10, nowAngle)
            return (
              <g>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className='stroke-foreground'
                  strokeWidth={2.5}
                  strokeLinecap='round'
                />
                <circle cx={x2} cy={y2} r={4} className='fill-foreground' />
              </g>
            )
          })()}

          {/* digital time */}
          <text
            x={C}
            y={C - 4}
            textAnchor='middle'
            dominantBaseline='central'
            className='fill-foreground text-[22px] font-bold tabular-nums'
          >
            {thaiTime.format(now)}
          </text>
          <text
            x={C}
            y={C + 18}
            textAnchor='middle'
            dominantBaseline='central'
            className='fill-muted-foreground text-[10px]'
          >
            เวลาไทย
          </text>
        </svg>

        <div className='flex w-full max-w-sm flex-col gap-5'>
          <div>
            <div className='hidden text-4xl font-bold tabular-nums lg:block'>
              {thaiTime.format(now)}
            </div>
            <div className='text-sm text-muted-foreground'>
              {thaiDate.format(now)}
            </div>
          </div>

          <div className='flex flex-col gap-2'>
            <div className='text-sm font-medium'>
              {openNow.length
                ? `เปิดอยู่ตอนนี้ (${openNow.length})`
                : 'ตอนนี้ไม่มีตลาดเปิด'}
            </div>
            {openNow.map((s) => (
              <div
                key={s.market.id}
                className='flex items-center justify-between gap-3 text-sm'
              >
                <span className='flex items-center gap-2'>
                  <span
                    className='size-3 rounded-full'
                    style={{ backgroundColor: s.market.color }}
                  />
                  {s.market.name}
                </span>
                <span className='text-muted-foreground tabular-nums'>
                  ปิดในอีก{' '}
                  {formatCountdown(s.nextChange.getTime() - now.getTime())}
                </span>
              </div>
            ))}
            {openNow.length > 1 && (
              <p className='text-xs text-muted-foreground'>
                ช่วงตลาดซ้อนกัน มักมีสภาพคล่องและความผันผวนสูงกว่าปกติ
              </p>
            )}
          </div>

          {nextOpen && (
            <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border p-3 text-sm'>
              <span>
                ตลาดถัดไป:{' '}
                <span className='font-medium'>{nextOpen.market.name}</span>
              </span>
              <span className='text-muted-foreground tabular-nums'>
                เปิดในอีก{' '}
                {formatCountdown(nextOpen.nextChange.getTime() - now.getTime())}
              </span>
            </div>
          )}

          <div className='grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground'>
            {MARKETS.map((m, i) => (
              <span key={m.id} className='flex items-center gap-1.5'>
                <span
                  className='size-2.5 rounded-sm'
                  style={{ backgroundColor: m.color }}
                />
                {i === 0 ? 'วงนอก: ' : ''}
                {m.name}
              </span>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
