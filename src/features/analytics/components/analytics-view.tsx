import { useMemo } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { AlertCircle, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { TradesSummary } from '@/features/trades/components/trades-summary'
import {
  describeTradingError,
  useCashFlows,
} from '@/features/trades/data/queries'
import {
  type Position,
  type TradingAccount,
} from '@/features/trades/data/types'
import { balanceHistory, computeAdvancedStats } from '../lib/advanced'
import {
  RANGES,
  type DayRange,
  type Range,
  closedInRange,
  rangeBounds,
  rangeLabel,
  rangeLabels,
} from '../lib/range'
import { computeSessionStats } from '../lib/sessions'
import { computeWeekdayStats } from '../lib/weekdays'
import { AdvancedStatsGrid } from './advanced-stats-grid'
import { DrawdownChart } from './drawdown-chart'
import { RangePicker } from './range-picker'
import { SessionsTable } from './sessions-table'
import { WeekdaysTable } from './weekdays-table'

const route = getRouteApi('/_authenticated/trades/')

type AnalyticsViewProps = {
  kind: 'advanced' | 'sessions' | 'weekdays'
  /** Trades of one account */
  positions: Position[]
  account: TradingAccount
  tabs: React.ReactNode
}

/** Advanced Statistics and Sessions tabs: statistics for the chosen range, then the tab's content. */
export function AnalyticsView({
  kind,
  positions,
  account,
  tabs,
}: AnalyticsViewProps) {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const days: DayRange = useMemo(
    () => ({ from: search.from, to: search.to }),
    [search.from, search.to]
  )
  const range: Range = days.from || days.to ? 'custom' : (search.range ?? 'all')
  const closed = useMemo(
    () => closedInRange(positions, range, new Date(), days),
    [positions, range, days]
  )

  return (
    <div className='flex flex-1 flex-col gap-4'>
      <TradesSummary
        positions={closed}
        account={account}
        scope={rangeLabel(range, days)}
      />
      {tabs}

      <div className='flex flex-wrap items-center gap-1'>
        {RANGES.map((r) => (
          <Button
            key={r}
            size='sm'
            variant={r === range ? 'default' : 'outline'}
            onClick={() =>
              navigate({
                search: (prev) => ({
                  ...prev,
                  range: r === 'all' ? undefined : r,
                  from: undefined,
                  to: undefined,
                }),
                replace: true,
              })
            }
          >
            {rangeLabels[r]}
          </Button>
        ))}
        <RangePicker
          value={days}
          active={range === 'custom'}
          onChange={(next) =>
            navigate({
              search: (prev) => ({
                ...prev,
                range: undefined,
                from: next.from,
                to: next.to,
              }),
              replace: true,
            })
          }
        />
        <p className='ms-auto text-xs text-muted-foreground'>
          นับไม้ที่ปิดแล้วตามเวลาปิด (เวลาไทย)
        </p>
      </div>

      {kind === 'advanced' ? (
        <AdvancedPanel
          positions={positions}
          closed={closed}
          account={account}
          range={range}
          days={days}
        />
      ) : kind === 'weekdays' ? (
        <WeekdaysTable
          stats={computeWeekdayStats(closed)}
          currency={account.currency}
        />
      ) : (
        <SessionsTable
          stats={computeSessionStats(closed)}
          currency={account.currency}
        />
      )}
    </div>
  )
}

function AdvancedPanel({
  positions,
  closed,
  account,
  range,
  days,
}: {
  positions: Position[]
  closed: Position[]
  account: TradingAccount
  range: Range
  days: DayRange
}) {
  const cashFlows = useCashFlows(account.login)
  const history = useMemo(() => {
    if (!cashFlows.data) return null
    const { start, end } = rangeBounds(range, new Date(), days)
    return balanceHistory(
      positions,
      cashFlows.data,
      account.balance ?? 0,
      start,
      end
    )
  }, [positions, cashFlows.data, account.balance, range, days])
  const stats = useMemo(
    () => (history ? computeAdvancedStats(closed, history.around) : null),
    [closed, history]
  )

  if (cashFlows.error) {
    return (
      <Alert variant='destructive'>
        <AlertCircle />
        <AlertTitle>โหลดรายการฝาก/ถอนไม่สำเร็จ</AlertTitle>
        <AlertDescription>
          {describeTradingError(cashFlows.error)}
        </AlertDescription>
      </Alert>
    )
  }
  if (!history || !stats) {
    return (
      <div className='flex items-center justify-center py-16 text-muted-foreground'>
        <Loader2 className='me-2 size-4 animate-spin' /> กำลังโหลด...
      </div>
    )
  }
  return (
    <div className={cn('flex flex-col gap-4')}>
      <DrawdownChart history={history} currency={account.currency} />
      <AdvancedStatsGrid s={stats} currency={account.currency} />
    </div>
  )
}
