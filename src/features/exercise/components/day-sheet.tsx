import { useState } from 'react'
import { ImageOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { formatDayKey } from '@/features/calendar/lib/format'
import { useDeleteSession, usePhotoUrls } from '../data/queries'
import {
  formatKcal,
  isSpeedPossible,
  sessionKcal,
  sumKcal,
} from '../lib/calories'
import {
  type ExerciseSession,
  formatDuration,
  formatKm,
  KIND_LABEL,
  sumSessions,
} from '../lib/sessions'

type DaySheetProps = {
  day: string | null
  sessions: ExerciseSession[]
  /** Null until the person fills in a weight: no calories then */
  weightKg: number | null
  onClose: () => void
  onAdd: (day: string) => void
  onEdit: (session: ExerciseSession) => void
}

/** Side panel with the rounds and photos of one day. */
export function DaySheet({
  day,
  sessions,
  weightKg,
  onClose,
  onAdd,
  onEdit,
}: DaySheetProps) {
  const total = sumSessions(sessions)
  const urls = usePhotoUrls(
    sessions.flatMap((s) => (s.photoPath ? [s.photoPath] : []))
  )
  const [deleting, setDeleting] = useState<ExerciseSession | null>(null)
  const remove = useDeleteSession()

  return (
    <Sheet open={day !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className='w-full gap-0 sm:max-w-md'>
        {day && (
          <>
            <SheetHeader>
              <SheetTitle>{formatDayKey(day)}</SheetTitle>
              <SheetDescription>
                {total.count
                  ? `รวม ${formatKm(total.km)} กม. · ${formatDuration(total.seconds)}${weightKg === null ? '' : ` · ${formatKcal(sumKcal(sessions, weightKg))} kcal`} · ${total.count} รอบ`
                  : 'ยังไม่มีบันทึกในวันนี้'}
              </SheetDescription>
            </SheetHeader>
            <div className='flex-1 space-y-4 overflow-y-auto px-4 pb-4'>
              {sessions.map((s) => {
                const kcal = weightKg && sessionKcal(s, weightKg)
                const url = s.photoPath ? urls.data?.[s.photoPath] : undefined
                return (
                  <div key={s.id} className='overflow-hidden rounded-lg border'>
                    {url && (
                      <a href={url} target='_blank' rel='noreferrer'>
                        <img
                          src={url}
                          alt={`รูป${KIND_LABEL[s.kind]} ${formatKm(s.km)} กม.`}
                          className='max-h-72 w-full bg-muted object-contain'
                        />
                      </a>
                    )}
                    {s.photoPath && !url && !urls.isLoading && (
                      <p className='flex items-center gap-2 bg-muted p-3 text-xs text-muted-foreground'>
                        <ImageOff className='size-4' /> โหลดรูปไม่สำเร็จ
                      </p>
                    )}
                    <div className='flex items-center gap-2 p-3'>
                      <Badge
                        variant={s.kind === 'run' ? 'default' : 'secondary'}
                      >
                        {KIND_LABEL[s.kind]}
                      </Badge>
                      <div className='min-w-0 flex-1 tabular-nums'>
                        <p className='font-semibold'>{formatKm(s.km)} กม.</p>
                        <p className='text-xs text-muted-foreground'>
                          {formatDuration(s.seconds)}
                          {kcal ? ` · ${formatKcal(kcal)} kcal` : ''}
                        </p>
                        {!isSpeedPossible(s) && (
                          <p className='text-xs text-amber-700 dark:text-amber-400'>
                            เร็วเกินจริง ช่วยเช็กระยะทางและเวลา
                          </p>
                        )}
                      </div>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label='แก้ไข'
                        onClick={() => onEdit(s)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label='ลบ'
                        onClick={() => setDeleting(s)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                )
              })}
              <Button
                variant='outline'
                className='w-full'
                onClick={() => onAdd(day)}
              >
                <Plus /> เพิ่มรอบในวันนี้
              </Button>
            </div>
            <ConfirmDialog
              open={deleting !== null}
              onOpenChange={(open) => !open && setDeleting(null)}
              title='ลบรอบนี้?'
              desc='ตัวเลขและรูปของรอบนี้จะถูกลบถาวร'
              cancelBtnText='ยกเลิก'
              confirmText='ลบ'
              destructive
              isLoading={remove.isPending}
              handleConfirm={() =>
                deleting &&
                remove.mutate(deleting, { onSettled: () => setDeleting(null) })
              }
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
