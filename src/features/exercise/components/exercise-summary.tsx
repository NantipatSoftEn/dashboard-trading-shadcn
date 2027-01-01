import { Card, CardContent } from '@/components/ui/card'
import { formatKcal, sumKcal } from '../lib/calories'
import {
  type ExerciseKind,
  type ExerciseSession,
  formatDuration,
  formatKm,
  KIND_LABEL,
  sumSessions,
  type Totals,
  weekKeys,
} from '../lib/sessions'

type ExerciseSummaryProps = {
  sessions: ExerciseSession[]
  today: string
  /** Null until the person fills in a weight: no calories then */
  weightKg: number | null
}

export function ExerciseSummary({
  sessions,
  today,
  weightKg,
}: ExerciseSummaryProps) {
  const week = new Set(weekKeys(today))
  const todaySessions = sessions.filter((s) => s.day === today)
  const weekSessions = sessions.filter((s) => week.has(s.day))
  const todayTotal = sumSessions(todaySessions)
  const weekTotal = sumSessions(weekSessions)
  const kcal = (list: ExerciseSession[]) =>
    weightKg === null ? null : sumKcal(list, weightKg)
  const all = sumSessions(sessions)

  return (
    <div className='grid gap-4 md:grid-cols-3'>
      <Card className='py-4'>
        <CardContent>
          <p className='text-sm text-muted-foreground'>วันนี้</p>
          <Big total={todayTotal} kcal={kcal(todaySessions)} />
          <p className='mt-2 text-xs text-muted-foreground'>
            {todayTotal.count
              ? `${todayTotal.count} รอบ`
              : 'วันนี้ยังไม่ได้บันทึก'}
          </p>
        </CardContent>
      </Card>

      <Card className='py-4'>
        <CardContent>
          <p className='text-sm text-muted-foreground'>สัปดาห์นี้</p>
          <Big total={weekTotal} kcal={kcal(weekSessions)} />
          <p className='mt-2 text-xs text-muted-foreground'>
            {weekTotal.count
              ? `${weekTotal.count} รอบ`
              : 'สัปดาห์นี้ยังไม่ได้บันทึก'}
          </p>
        </CardContent>
      </Card>

      <Card className='py-4'>
        <CardContent>
          <p className='text-sm text-muted-foreground'>ทั้งหมด</p>
          <Big total={all} kcal={kcal(sessions)} />
          <div className='mt-2 space-y-0.5 text-xs text-muted-foreground'>
            {(['walk', 'run'] as ExerciseKind[]).map((kind) => {
              const t = sumSessions(sessions.filter((s) => s.kind === kind))
              return (
                <p key={kind}>
                  {KIND_LABEL[kind]} {formatKm(t.km)} กม. ·{' '}
                  {formatDuration(t.seconds)} · {t.count} รอบ
                </p>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Big({ total, kcal }: { total: Totals; kcal: number | null }) {
  return (
    <div className='flex flex-wrap items-baseline gap-x-3'>
      <p className='text-3xl font-bold tabular-nums'>
        {formatKm(total.km)}{' '}
        <span className='text-base font-medium text-muted-foreground'>กม.</span>
      </p>
      <p className='font-medium tabular-nums'>
        {formatDuration(total.seconds)}
      </p>
      {kcal !== null && (
        <p className='font-medium tabular-nums'>{formatKcal(kcal)} kcal</p>
      )}
    </div>
  )
}
