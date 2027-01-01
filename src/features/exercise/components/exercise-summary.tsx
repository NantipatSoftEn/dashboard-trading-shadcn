import { useState } from 'react'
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
import { useSaveGoal } from '../data/queries'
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
  goalKm: number
}

export function ExerciseSummary({
  sessions,
  today,
  goalKm,
}: ExerciseSummaryProps) {
  const week = new Set(weekKeys(today))
  const todayTotal = sumSessions(sessions.filter((s) => s.day === today))
  const weekTotal = sumSessions(sessions.filter((s) => week.has(s.day)))
  const all = sumSessions(sessions)
  const percent = Math.floor((weekTotal.km / goalKm) * 100)
  const left = Math.round((goalKm - weekTotal.km) * 100) / 100

  return (
    <div className='grid gap-4 md:grid-cols-3'>
      <Card className='py-4'>
        <CardContent>
          <p className='text-sm text-muted-foreground'>วันนี้</p>
          <Big total={todayTotal} />
          <p className='mt-2 text-xs text-muted-foreground'>
            {todayTotal.count
              ? `${todayTotal.count} รอบ`
              : 'วันนี้ยังไม่ได้บันทึก'}
          </p>
        </CardContent>
      </Card>

      <Card className='py-4'>
        <CardContent>
          <div className='flex items-center justify-between'>
            <p className='text-sm text-muted-foreground'>สัปดาห์นี้</p>
            <GoalEditor goalKm={goalKm} />
          </div>
          <Big total={weekTotal} />
          <div
            role='progressbar'
            aria-label='เป้าสัปดาห์นี้'
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, percent)}
            className='mt-3 h-2 overflow-hidden rounded-full bg-muted'
          >
            <div
              className={cn(
                'h-full rounded-full',
                left <= 0 ? 'bg-emerald-500' : 'bg-primary'
              )}
              style={{ width: `${Math.min(100, percent)}%` }}
            />
          </div>
          <p className='mt-2 text-xs text-muted-foreground'>
            {left <= 0
              ? `ถึงเป้าแล้ว (${percent}%)`
              : `${percent}% ของเป้า เหลืออีก ${formatKm(left)} กม.`}
          </p>
        </CardContent>
      </Card>

      <Card className='py-4'>
        <CardContent>
          <p className='text-sm text-muted-foreground'>ทั้งหมด</p>
          <Big total={all} />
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

function Big({ total }: { total: Totals }) {
  return (
    <div className='flex flex-wrap items-baseline gap-x-3'>
      <p className='text-3xl font-bold tabular-nums'>
        {formatKm(total.km)}{' '}
        <span className='text-base font-medium text-muted-foreground'>กม.</span>
      </p>
      <p className='font-medium tabular-nums'>
        {formatDuration(total.seconds)}
      </p>
    </div>
  )
}

function GoalEditor({ goalKm }: { goalKm: number }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const save = useSaveGoal()
  const km = Math.round(Number(text) * 100) / 100
  const valid = km > 0 && km <= 1000

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setText(String(goalKm))
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <Button variant='ghost' size='sm' className='-my-1 h-7 px-2 text-xs'>
          เป้า {formatKm(goalKm)} กม. <Pencil className='size-3' />
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-64' align='end'>
        <form
          className='space-y-3'
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) save.mutate(km, { onSuccess: () => setOpen(false) })
          }}
        >
          <Label htmlFor='weekly-goal'>เป้าต่อสัปดาห์ (กม.)</Label>
          <div className='flex gap-2'>
            <Input
              id='weekly-goal'
              inputMode='decimal'
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type='submit' disabled={!valid || save.isPending}>
              บันทึก
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
