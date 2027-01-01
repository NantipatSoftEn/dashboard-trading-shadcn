import { useId, useState } from 'react'
import { Pencil } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { formatDayKey } from '@/features/calendar/lib/format'
import {
  type ExerciseGoals,
  type SaveGoalArgs,
  useSaveGoal,
} from '../data/queries'
import {
  formatKcal,
  goalProgress,
  isSpeedPossible,
  reachedDay,
  sessionsOfGoal,
  sumKcal,
} from '../lib/calories'
import {
  type ExerciseKind,
  type ExerciseSession,
  formatDuration,
  formatKm,
  KIND_LABEL,
} from '../lib/sessions'

type CalorieGoalProps = {
  sessions: ExerciseSession[]
  /** Null until the first goal is set */
  goals: ExerciseGoals | null
  onSelectDay: (day: string) => void
}

/** Calories burned toward the current goal, which has no deadline. */
export function CalorieGoal({
  sessions: allSessions,
  goals,
  onSelectDay,
}: CalorieGoalProps) {
  if (!goals) {
    return (
      <Card className='py-4'>
        <CardContent className='space-y-3'>
          <div>
            <p className='font-semibold'>ตั้งเป้าแคลอรี่</p>
            <p className='text-sm text-muted-foreground'>
              ใส่น้ำหนักตัวเพื่อคำนวณแคลอรี่ของทุกรอบที่บันทึกไว้
              เป้านี้สะสมไปเรื่อย ๆ ไม่มีกำหนด
            </p>
          </div>
          <div className='max-w-md'>
            <GoalForm />
          </div>
        </CardContent>
      </Card>
    )
  }

  const { weightKg, current, finished } = goals
  const { goalKcal } = current
  const sessions = sessionsOfGoal(allSessions, current)
  const total = sumKcal(sessions, weightKg)
  const { percent, left } = goalProgress(total, goalKcal)
  const impossible = sessions.filter((s) => !isSpeedPossible(s))

  return (
    <Card className='py-4'>
      <CardContent>
        <div className='flex items-center justify-between gap-2'>
          <p className='text-sm text-muted-foreground'>
            เป้าแคลอรี่สะสม (ไม่มีกำหนด)
          </p>
          <GoalEditor goals={goals} />
        </div>
        <div className='flex flex-wrap items-baseline justify-between gap-x-3'>
          <p className='text-3xl font-bold tabular-nums'>
            {formatKcal(total)}{' '}
            <span className='text-base font-medium text-muted-foreground'>
              / {formatKcal(goalKcal)} kcal
            </span>
          </p>
          <p className='text-xl font-semibold tabular-nums'>
            {formatKcal(percent)}%
          </p>
        </div>
        <div
          role='progressbar'
          aria-label='เป้าแคลอรี่สะสม'
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, percent)}
          className='mt-3 h-4 overflow-hidden rounded-full bg-muted'
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width]',
              left === 0 ? 'bg-emerald-500' : 'bg-primary'
            )}
            style={{ width: `${Math.min(100, percent)}%` }}
          />
        </div>
        <div className='mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground tabular-nums'>
          <p>
            {left === 0 ? 'ถึงเป้าแล้ว' : `เหลืออีก ${formatKcal(left)} kcal`}
          </p>
          <p>
            {(['walk', 'run'] as ExerciseKind[])
              .map((kind) => {
                const kcal = sumKcal(
                  sessions.filter((s) => s.kind === kind),
                  weightKg
                )
                return `${KIND_LABEL[kind]} ${formatKcal(kcal)} kcal`
              })
              .join(' · ')}
          </p>
        </div>
        {left === 0 && (
          <div className='mt-3 space-y-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3'>
            <p className='text-sm'>
              ถึงเป้าแล้ว ตั้งเป้าใหม่ได้เลย ยอดจะเริ่มนับจาก 0
              และเก็บเป้านี้ไว้ในประวัติ
            </p>
            <div className='max-w-md'>
              <GoalForm
                key={current.id}
                goalKcal={goalKcal}
                weightKg={weightKg}
                submitLabel='เริ่มเป้าใหม่'
                finish={{
                  id: current.id,
                  kcal: total,
                  reachedDay: reachedDay(sessions, weightKg, goalKcal),
                }}
              />
            </div>
          </div>
        )}
        {impossible.length > 0 && (
          <div className='mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm'>
            <p>
              ไม่ได้นับ {impossible.length} รอบ เพราะเร็วเกินจริง
              ตัวเลขน่าจะพิมพ์ผิด กดเพื่อไปแก้
            </p>
            <div className='mt-1 flex flex-wrap gap-x-4'>
              {impossible.map((s) => (
                <Button
                  key={s.id}
                  variant='link'
                  size='sm'
                  className='h-auto shrink px-0 py-1 text-start whitespace-normal underline'
                  onClick={() => onSelectDay(s.day)}
                >
                  {formatDayKey(s.day)}: {formatKm(s.km)} กม. ใน{' '}
                  {formatDuration(s.seconds)}
                </Button>
              ))}
            </div>
          </div>
        )}
        <p className='mt-3 text-xs text-muted-foreground'>
          ค่าประมาณจากน้ำหนัก {weightKg} กก. ระยะทาง และเวลา บนทางราบ
        </p>
        {finished.length > 0 && (
          <div className='mt-3 border-t pt-3'>
            <p className='text-sm font-medium'>
              เป้าที่ทำสำเร็จ ({finished.length})
            </p>
            <ul className='mt-1 space-y-1 text-sm text-muted-foreground tabular-nums'>
              {finished.map((g) => (
                <li key={g.id} className='flex flex-wrap gap-x-3'>
                  <span className='text-foreground'>
                    {formatKcal(g.goalKcal)} kcal
                  </span>
                  {g.reachedDay && (
                    <span>ถึงเป้า {formatDayKey(g.reachedDay)}</span>
                  )}
                  {g.finalKcal !== null && (
                    <span>ทำได้ {formatKcal(g.finalKcal)} kcal</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function GoalEditor({ goals }: { goals: ExerciseGoals }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant='ghost' size='sm' className='-my-1 h-7 px-2 text-xs'>
          แก้เป้า/น้ำหนัก <Pencil className='size-3' />
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-72' align='end'>
        <GoalForm
          goalKcal={goals.current.goalKcal}
          weightKg={goals.weightKg}
          editId={goals.current.id}
          onSaved={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  )
}

const toNumber = (text: string) => Number(text.replace(/,/g, '').trim())

type GoalFormProps = {
  goalKcal?: number
  weightKg?: number
  submitLabel?: string
  onSaved?: () => void
} & Pick<SaveGoalArgs, 'editId' | 'finish'>

function GoalForm({
  goalKcal: oldGoal,
  weightKg: oldWeight,
  submitLabel = 'บันทึก',
  onSaved,
  editId,
  finish,
}: GoalFormProps) {
  const id = useId()
  const [goal, setGoal] = useState(oldGoal ? String(oldGoal) : '')
  const [weight, setWeight] = useState(oldWeight ? String(oldWeight) : '')
  const save = useSaveGoal()
  const goalKcal = Math.round(toNumber(goal))
  const weightKg = Math.round(toNumber(weight) * 10) / 10
  const valid =
    goalKcal > 0 && goalKcal <= 10_000_000 && weightKg >= 20 && weightKg <= 300

  return (
    <form
      className='space-y-3'
      onSubmit={(e) => {
        e.preventDefault()
        if (valid)
          save.mutate(
            { goalKcal, weightKg, editId, finish },
            { onSuccess: onSaved }
          )
      }}
    >
      <div className='grid grid-cols-2 gap-2'>
        <div className='space-y-1.5'>
          <Label htmlFor={`${id}-goal`}>เป้า (kcal)</Label>
          <Input
            id={`${id}-goal`}
            inputMode='numeric'
            autoComplete='off'
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
        </div>
        <div className='space-y-1.5'>
          <Label htmlFor={`${id}-weight`}>น้ำหนัก (กก.)</Label>
          <Input
            id={`${id}-weight`}
            inputMode='decimal'
            autoComplete='off'
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </div>
      </div>
      {weight.trim() !== '' && !(weightKg >= 20 && weightKg <= 300) && (
        <p className='text-xs text-destructive'>
          น้ำหนักต้องอยู่ที่ 20–300 กก.
        </p>
      )}
      <Button type='submit' disabled={!valid || save.isPending}>
        {submitLabel}
      </Button>
    </form>
  )
}
