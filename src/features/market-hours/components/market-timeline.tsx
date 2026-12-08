import { Card, CardContent } from '@/components/ui/card'
import { thaiTime } from '../lib/format'
import { lastThaiHour, MARKETS, marketWindows } from '../lib/markets'

const DAY = 86_400_000
const START_HOUR = 5
const LABEL_W = 'w-28 shrink-0'

/** 24 hours in Thai time from 05:00, one row per market, with a line at now. */
export function MarketTimeline({ now }: { now: Date }) {
  const start = lastThaiHour(now, START_HOUR)
  const end = new Date(start.getTime() + DAY)
  const pct = (t: number) => ((t - start.getTime()) / DAY) * 100
  const nowPct = pct(now.getTime())
  const hours = Array.from(
    { length: 24 },
    (_, i) => (START_HOUR + i) % 24 || 24
  )
  const grid = {
    backgroundImage:
      'repeating-linear-gradient(to right, var(--border) 0 1px, transparent 1px calc(100% / 24))',
  }

  return (
    <Card>
      <CardContent className='flex flex-col gap-3'>
        <div className='overflow-x-auto'>
          <div className='min-w-[760px]'>
            {/* hour header */}
            <div className='flex'>
              <div className={LABEL_W} />
              <div className='grid flex-1 grid-cols-24 text-center text-xs font-medium text-muted-foreground'>
                {hours.map((h) => (
                  <div key={h} className='py-1'>
                    {h}
                  </div>
                ))}
              </div>
            </div>

            <div className='flex'>
              <div className={`${LABEL_W} flex flex-col`}>
                {MARKETS.map((m) => (
                  <div
                    key={m.id}
                    className='flex h-9 items-center gap-2 pe-2 text-sm'
                  >
                    <span
                      className='size-2.5 shrink-0 rounded-sm'
                      style={{ backgroundColor: m.color }}
                    />
                    <span className='truncate'>{m.name}</span>
                  </div>
                ))}
              </div>

              <div className='relative flex-1 border-y border-e' style={grid}>
                {MARKETS.map((m) => (
                  <div
                    key={m.id}
                    className='relative h-9 border-b last:border-b-0'
                  >
                    {marketWindows(m, start, end).map((w) => {
                      const left = Math.max(0, pct(w.open.getTime()))
                      const right = Math.min(100, pct(w.close.getTime()))
                      const open =
                        w.open.getTime() <= now.getTime() &&
                        now.getTime() < w.close.getTime()
                      return (
                        <div
                          key={w.open.getTime()}
                          className='absolute inset-y-1.5 flex items-center justify-center overflow-hidden rounded-sm px-1 text-[11px] font-semibold whitespace-nowrap text-white uppercase'
                          style={{
                            left: `${left}%`,
                            width: `${right - left}%`,
                            backgroundColor: m.color,
                            boxShadow: open
                              ? '0 0 0 2px var(--background), 0 0 0 4px ' +
                                m.color
                              : undefined,
                          }}
                          title={m.name}
                        >
                          {right - left > 8 ? m.name : ''}
                        </div>
                      )
                    })}
                  </div>
                ))}

                {/* now line */}
                <div
                  className='pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-foreground'
                  style={{ left: `${nowPct}%` }}
                >
                  <span className='absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-foreground px-1 text-[10px] font-medium whitespace-nowrap text-background tabular-nums'>
                    {thaiTime.format(now).slice(0, 5)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className='text-xs text-muted-foreground'>
          เวลาไทย (GMT+7) ตั้งแต่ 05:00 วันนี้ถึง 05:00 พรุ่งนี้
          เวลาเปิด-ปิดคิดจากเวลาท้องถิ่นของแต่ละตลาด จึงขยับตาม daylight saving
          เอง ตลาดปิดวันเสาร์-อาทิตย์ (ไม่รวมวันหยุดนักขัตฤกษ์) กรอบรอบแถบ =
          ตลาดที่เปิดอยู่ตอนนี้
        </p>
      </CardContent>
    </Card>
  )
}
