import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  describeExerciseError,
  saveSession,
  usePhotoUrls,
  useReloadSessions,
} from '../data/queries'
import { type Draft, emptyDraft, parseDraft } from '../lib/draft'
import { photoDay, preparePhoto } from '../lib/photo'
import { type ExerciseKind, KIND_LABEL } from '../lib/sessions'

type SessionDialogProps = {
  /** The row to start with: an empty one, or a saved session to edit */
  initial: Draft
  today: string
  onClose: () => void
}

const isBlank = (d: Draft) =>
  !d.id && !d.photo && !d.km && !d.hours && !d.minutes && !d.seconds

/** Add one or many rounds (one per photo), or edit a saved one. */
export function SessionDialog({ initial, today, onClose }: SessionDialogProps) {
  const isEdit = !!initial.id
  const [drafts, setDrafts] = useState<Draft[]>([initial])
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const photosInput = useRef<HTMLInputElement>(null)
  const previews = useRef<string[]>([])
  const reload = useReloadSessions()

  // Free the preview images when the dialog goes away
  useEffect(() => {
    const urls = previews.current
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const patch = (key: string, change: Partial<Draft>) =>
    setDrafts((list) =>
      list.map((d) =>
        d.key === key ? { ...d, error: undefined, ...change } : d
      )
    )

  const load = async (file: File) => {
    const photo = await preparePhoto(file)
    previews.current.push(photo.previewUrl)
    const { day, sure } = await photoDay(file)
    return { photo, day: day > today ? today : day, dateUnsure: !sure }
  }

  const addPhotos = async (files: File[]) => {
    if (!files.length) return
    setReading(true)
    const failed: string[] = []
    // One at a time: decoding many phone photos together can run out of memory
    for (const file of files) {
      try {
        const loaded = await load(file)
        setDrafts((list) => [
          ...list.filter((d) => !isBlank(d)),
          { ...emptyDraft(today, list[list.length - 1]?.kind), ...loaded },
        ])
      } catch {
        failed.push(file.name)
      }
    }
    setReading(false)
    if (failed.length) showUnreadable(failed)
  }

  const replacePhoto = async (draft: Draft, file: File) => {
    setReading(true)
    try {
      const { photo, day, dateUnsure } = await load(file)
      // When editing, the date was already checked: keep it
      patch(draft.key, draft.id ? { photo } : { photo, day, dateUnsure })
    } catch {
      showUnreadable([file.name])
    }
    setReading(false)
  }

  const save = async () => {
    const checked = drafts.map((d) => ({ d, result: parseDraft(d, today) }))
    if (checked.some(({ result }) => 'error' in result)) {
      setDrafts(
        checked.map(({ d, result }) => ({
          ...d,
          error: 'error' in result ? result.error : undefined,
        }))
      )
      return
    }
    setSaving(true)
    let saved = 0
    const left: Draft[] = []
    for (const { d, result } of checked) {
      if (!('value' in result)) continue
      try {
        await saveSession({
          id: d.id,
          input: result.value,
          photo: d.photo?.blob ?? null,
          keepPath: d.savedPhotoPath,
          oldPath: initial.savedPhotoPath,
        })
        saved += 1
      } catch (e) {
        left.push({ ...d, error: describeExerciseError(e) })
      }
    }
    if (saved) {
      await reload()
      toast.success(isEdit ? 'บันทึกแล้ว' : `บันทึกแล้ว ${saved} รอบ`)
    }
    setSaving(false)
    if (left.length) setDrafts(left)
    else onClose()
  }

  const busy = reading || saving

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className='flex max-h-[90svh] flex-col sm:max-w-lg'>
        <DialogHeader className='text-start'>
          <DialogTitle>
            {isEdit ? 'แก้ไขรอบนี้' : 'บันทึกเดิน/วิ่ง'}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'แก้ตัวเลข วันที่ หรือเปลี่ยนรูปได้'
              : 'เลือกได้หลายรูปพร้อมกัน หนึ่งรูปคือหนึ่งรอบ วันที่เติมให้จากวันที่ถ่ายรูป'}
          </DialogDescription>
        </DialogHeader>

        {!isEdit && (
          <>
            <input
              ref={photosInput}
              type='file'
              accept='image/*'
              multiple
              hidden
              data-testid='photos-input'
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                void addPhotos(files)
              }}
            />
            <Button
              type='button'
              variant='outline'
              disabled={busy}
              onClick={() => photosInput.current?.click()}
            >
              {reading ? <Loader2 className='animate-spin' /> : <ImagePlus />}
              {reading ? 'กำลังอ่านรูป' : 'เลือกรูป (หลายรูปได้)'}
            </Button>
          </>
        )}

        <form
          id='exercise-form'
          className='-mx-1 flex-1 space-y-3 overflow-y-auto px-1'
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          {drafts.map((d, i) => (
            <DraftRow
              key={d.key}
              draft={d}
              number={drafts.length > 1 ? i + 1 : null}
              today={today}
              disabled={busy}
              onChange={(change) => patch(d.key, change)}
              onPhoto={(file) => void replacePhoto(d, file)}
              onRemove={
                drafts.length > 1
                  ? () =>
                      setDrafts((list) => list.filter((x) => x.key !== d.key))
                  : undefined
              }
            />
          ))}
          {!isEdit && (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              disabled={busy}
              onClick={() =>
                setDrafts((list) => [
                  ...list,
                  emptyDraft(
                    list[list.length - 1]?.day ?? today,
                    list[list.length - 1]?.kind
                  ),
                ])
              }
            >
              <Plus /> เพิ่มอีกรอบแบบไม่มีรูป
            </Button>
          )}
        </form>

        <DialogFooter>
          <Button variant='outline' disabled={saving} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type='submit' form='exercise-form' disabled={busy}>
            {saving && <Loader2 className='animate-spin' />}
            {drafts.length > 1 ? `บันทึก ${drafts.length} รอบ` : 'บันทึก'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function showUnreadable(names: string[]) {
  toast.error(`เปิดรูปไม่ได้: ${names.join(', ')}`, {
    description:
      'เบราว์เซอร์นี้อาจไม่รองรับไฟล์ชนิดนี้ (เช่น HEIC) ลองเลือกจากมือถือ หรือแปลงเป็น JPG ก่อน',
  })
}

function DraftRow({
  draft,
  number,
  today,
  disabled,
  onChange,
  onPhoto,
  onRemove,
}: {
  draft: Draft
  number: number | null
  today: string
  disabled: boolean
  onChange: (change: Partial<Draft>) => void
  onPhoto: (file: File) => void
  onRemove?: () => void
}) {
  const saved = usePhotoUrls(draft.savedPhotoPath ? [draft.savedPhotoPath] : [])
  const image =
    draft.photo?.previewUrl ??
    (draft.savedPhotoPath ? saved.data?.[draft.savedPhotoPath] : undefined)
  const hasPhoto = !!draft.photo || !!draft.savedPhotoPath
  const id = (name: string) => `${draft.key}-${name}`

  return (
    <fieldset disabled={disabled} className='space-y-3 rounded-lg border p-3'>
      {(number !== null || onRemove) && (
        <div className='flex items-center justify-between text-sm font-medium'>
          รอบที่ {number}
          <Button
            type='button'
            variant='ghost'
            size='icon'
            className='size-7'
            aria-label={`เอารอบที่ ${number} ออก`}
            onClick={onRemove}
          >
            <X />
          </Button>
        </div>
      )}

      {image && (
        <a href={image} target='_blank' rel='noreferrer' className='block'>
          <img
            src={image}
            alt='รูปที่แนบ กดเพื่อดูขนาดเต็ม'
            className='max-h-56 w-full rounded-md bg-muted object-contain'
          />
        </a>
      )}
      <div className='flex gap-2'>
        <Button asChild type='button' variant='outline' size='sm'>
          <label className='cursor-pointer'>
            <ImagePlus /> {hasPhoto ? 'เปลี่ยนรูป' : 'แนบรูป'}
            <input
              type='file'
              accept='image/*'
              className='sr-only'
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) onPhoto(file)
              }}
            />
          </label>
        </Button>
        {hasPhoto && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() =>
              onChange({ photo: null, savedPhotoPath: null, dateUnsure: false })
            }
          >
            เอารูปออก
          </Button>
        )}
      </div>

      <div className='grid gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor={id('day')}>วันที่</Label>
          <Input
            id={id('day')}
            type='date'
            max={today}
            value={draft.day}
            onChange={(e) =>
              onChange({ day: e.target.value, dateUnsure: false })
            }
          />
        </div>
        <div className='space-y-1.5'>
          <Label>ประเภท</Label>
          <div className='grid grid-cols-2 gap-1'>
            {(['walk', 'run'] as ExerciseKind[]).map((kind) => (
              <Button
                key={kind}
                type='button'
                variant={draft.kind === kind ? 'default' : 'outline'}
                aria-pressed={draft.kind === kind}
                onClick={() => onChange({ kind })}
              >
                {KIND_LABEL[kind]}
              </Button>
            ))}
          </div>
        </div>
      </div>
      {draft.dateUnsure && (
        <p className='text-xs text-amber-700 dark:text-amber-400'>
          รูปนี้ไม่มีวันที่ถ่ายในไฟล์ วันที่นี้มาจากวันที่ของไฟล์
          ช่วยเช็กก่อนบันทึก
        </p>
      )}

      <div className='grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-2'>
        {(
          [
            ['km', 'กิโลเมตร', 'decimal', '5.2'],
            ['hours', 'ชั่วโมง', 'numeric', '0'],
            ['minutes', 'นาที', 'numeric', '45'],
            ['seconds', 'วินาที', 'numeric', '0'],
          ] as const
        ).map(([name, label, mode, placeholder]) => (
          <div key={name} className='space-y-1.5'>
            <Label htmlFor={id(name)}>{label}</Label>
            <Input
              id={id(name)}
              inputMode={mode}
              autoComplete='off'
              placeholder={placeholder}
              value={draft[name]}
              onChange={(e) => onChange({ [name]: e.target.value })}
            />
          </div>
        ))}
      </div>
      {draft.error && (
        <p role='alert' className='text-sm text-destructive'>
          {draft.error}
        </p>
      )}
    </fieldset>
  )
}
