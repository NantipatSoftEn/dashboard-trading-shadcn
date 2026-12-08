import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { localTime, thaiDayLabel } from '../lib/format'
import {
  formatCountdown,
  formatThaiWindow,
  type MarketStatus,
} from '../lib/markets'

/** One card per market: open or closed, its hours in Thai time and a countdown. */
export function MarketCards({
  now,
  statuses,
}: {
  now: Date
  statuses: MarketStatus[]
}) {
  return (
    <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
      {statuses.map((s) => {
        const { market, open, window } = s
        const left = s.nextChange.getTime() - now.getTime()
        const total = window.close.getTime() - window.open.getTime()
        const done = open ? ((total - left) / total) * 100 : 0
        const day = thaiDayLabel(window.open, now)
        return (
          <Card key={market.id} className='gap-3'>
            <CardContent className='flex flex-col gap-3'>
              <div className='flex items-start justify-between gap-2'>
                <div className='flex items-center gap-3'>
                  <span
                    className='flex size-9 items-center justify-center rounded-full text-xs font-bold text-white'
                    style={{ backgroundColor: market.color }}
                  >
                    {market.code}
                  </span>
                  <div>
                    <div className='font-semibold'>{market.name}</div>
                    <div className='text-xs text-muted-foreground'>
                      {market.city} · {localTime(now, market.timeZone)}
                    </div>
                  </div>
                </div>
                <Badge
                  variant={open ? 'default' : 'secondary'}
                  className={open ? 'bg-emerald-600 text-white' : undefined}
                >
                  {open ? 'เปิดอยู่' : 'ปิด'}
                </Badge>
              </div>

              <div className='flex items-end justify-between gap-2'>
                <div>
                  <div className='text-xs text-muted-foreground'>
                    เวลาไทย{day ? ` (${day})` : ''}
                  </div>
                  <div className='text-lg font-semibold tabular-nums'>
                    {formatThaiWindow(window)} น.
                  </div>
                </div>
                <div className='text-end text-sm'>
                  <div className='text-xs text-muted-foreground'>
                    {open ? 'ปิดในอีก' : 'เปิดในอีก'}
                  </div>
                  <div className='font-medium tabular-nums'>
                    {formatCountdown(left)}
                  </div>
                </div>
              </div>

              <div className='h-1.5 overflow-hidden rounded-full bg-muted'>
                <div
                  className='h-full rounded-full'
                  style={{ width: `${done}%`, backgroundColor: market.color }}
                />
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
