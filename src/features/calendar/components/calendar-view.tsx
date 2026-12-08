import { useMemo, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TradesSummary } from '@/features/trades/components/trades-summary'
import {
  type Position,
  type TradingAccount,
} from '@/features/trades/data/types'
import {
  type DayStats,
  type Month,
  groupByDay,
  initialMonth,
  monthKey,
  monthOfKey,
  shiftMonth,
  todayKey,
} from '../lib/daily'
import { formatMonth } from '../lib/format'
import { DayTradesSheet } from './day-trades-sheet'
import { MonthFacts } from './month-facts'
import { PnlCalendar } from './pnl-calendar'

const route = getRouteApi('/_authenticated/trades/')

type CalendarViewProps = {
  /** Trades of one account */
  positions: Position[]
  account: TradingAccount
  /** The list / calendar tab switcher, shown under the statistics */
  tabs: React.ReactNode
}

/** Calendar tab: statistics for the month shown, then the daily P&L grid. */
export function CalendarView({ positions, account, tabs }: CalendarViewProps) {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const days = useMemo(() => groupByDay(positions), [positions])
  const today = todayKey()
  const month: Month = useMemo(
    () => (search.month ? monthOfKey(search.month) : initialMonth(days, today)),
    [search.month, days, today]
  )
  const [selected, setSelected] = useState<DayStats | null>(null)

  const prefix = monthKey(month)
  const monthDays = [...days.values()].filter((d) => d.key.startsWith(prefix))
  const monthPositions = monthDays.flatMap((d) => d.positions)

  const goTo = (m: Month) =>
    navigate({
      search: (prev) => ({ ...prev, month: monthKey(m) }),
      replace: true,
    })

  return (
    <div className='flex flex-1 flex-col gap-4'>
      <TradesSummary
        positions={monthPositions}
        account={account}
        scope={formatMonth(month)}
      />
      {tabs}

      <div className='flex flex-wrap items-center gap-2'>
        <Button
          variant='outline'
          size='icon'
          aria-label='เดือนก่อน'
          onClick={() => goTo(shiftMonth(month, -1))}
        >
          <ChevronLeft />
        </Button>
        <h3 className='min-w-40 text-center text-lg font-semibold'>
          {formatMonth(month)}
        </h3>
        <Button
          variant='outline'
          size='icon'
          aria-label='เดือนถัดไป'
          onClick={() => goTo(shiftMonth(month, 1))}
        >
          <ChevronRight />
        </Button>
        <Button
          variant='ghost'
          size='sm'
          onClick={() => goTo(monthOfKey(today))}
          disabled={prefix === today.slice(0, 7)}
        >
          เดือนนี้
        </Button>
        <p className='ms-auto text-xs text-muted-foreground'>
          กำไร/ขาดทุนสุทธิรายวัน นับตามเวลาปิดออเดอร์ (เวลาไทย)
        </p>
      </div>

      <MonthFacts days={monthDays} />

      <PnlCalendar
        month={month}
        days={days}
        today={today}
        onSelectDay={setSelected}
      />

      <DayTradesSheet
        day={selected}
        currency={account.currency}
        onOpenChange={(open) => !open && setSelected(null)}
      />
    </div>
  )
}
