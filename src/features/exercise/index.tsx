import { useMemo, useState } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import {
  type Month,
  monthKey,
  monthOfKey,
  shiftMonth,
  todayKey,
} from '@/features/calendar/lib/daily'
import { formatMonth } from '@/features/calendar/lib/format'
import { CalorieGoal } from './components/calorie-goal'
import { DaySheet } from './components/day-sheet'
import { ExerciseCalendar } from './components/exercise-calendar'
import { ExerciseSummary } from './components/exercise-summary'
import { SessionDialog } from './components/session-dialog'
import {
  describeExerciseError,
  useExerciseSessions,
  useExerciseGoals,
} from './data/queries'
import { type Draft, draftFromSession, emptyDraft } from './lib/draft'
import {
  formatDuration,
  formatKm,
  groupByDay,
  sumSessions,
} from './lib/sessions'

const route = getRouteApi('/_authenticated/exercise/')

export function Exercise() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const query = useExerciseSessions()
  const goals = useExerciseGoals()
  const weightKg = goals.data?.weightKg ?? null
  const [day, setDay] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)

  const today = todayKey()
  const sessions = useMemo(() => query.data ?? [], [query.data])
  const days = useMemo(() => groupByDay(sessions), [sessions])
  const month = monthOfKey(search.month ?? today)
  const prefix = monthKey(month)
  const monthTotal = sumSessions(
    sessions.filter((s) => s.day.startsWith(prefix))
  )

  const goTo = (m: Month) => {
    const key = monthKey(m)
    navigate({
      search: { month: key === today.slice(0, 7) ? undefined : key },
      replace: true,
    })
  }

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
            <h2 className='text-2xl font-bold tracking-tight'>เดิน/วิ่ง</h2>
            <p className='text-sm text-muted-foreground'>
              บันทึกระยะทางและเวลาออกกำลังกาย เห็นเฉพาะบัญชีของคุณ
            </p>
          </div>
          <Button onClick={() => setDraft(emptyDraft(today))}>
            <Plus /> บันทึกรอบใหม่
          </Button>
        </div>

        {query.isError ? (
          <p className='text-sm text-destructive'>
            {describeExerciseError(query.error)}
          </p>
        ) : query.isLoading ? (
          <>
            <Skeleton className='h-36 w-full' />
            <Skeleton className='h-96 w-full' />
          </>
        ) : (
          <>
            {goals.isError ? (
              <p className='text-sm text-destructive'>
                {describeExerciseError(goals.error)}
              </p>
            ) : goals.isLoading ? (
              <Skeleton className='h-36 w-full' />
            ) : (
              <CalorieGoal
                sessions={sessions}
                goals={goals.data ?? null}
                onSelectDay={setDay}
              />
            )}
            <ExerciseSummary
              sessions={sessions}
              today={today}
              weightKg={weightKg}
            />

            <div className='flex flex-col gap-3'>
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
                <p className='ms-auto text-sm text-muted-foreground'>
                  ทั้งเดือนรวม {formatKm(monthTotal.km)} กม. ·{' '}
                  {formatDuration(monthTotal.seconds)}
                </p>
              </div>
              <ExerciseCalendar
                month={month}
                days={days}
                today={today}
                onSelectDay={setDay}
              />
            </div>
          </>
        )}
      </Main>

      <DaySheet
        day={day}
        sessions={day ? (days.get(day) ?? []) : []}
        weightKg={weightKg}
        onClose={() => setDay(null)}
        onAdd={(d) => setDraft(emptyDraft(d))}
        onEdit={(s) => setDraft(draftFromSession(s))}
      />
      {draft && (
        <SessionDialog
          key={draft.key}
          initial={draft}
          today={today}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  )
}
