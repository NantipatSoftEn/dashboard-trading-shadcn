import { type PreparedPhoto } from './photo'
import { type ExerciseKind, type ExerciseSession } from './sessions'

/** One form row: numbers stay as typed text until they are saved. */
export type Draft = {
  key: string
  /** Set when editing a saved session */
  id?: string
  day: string
  kind: ExerciseKind
  km: string
  hours: string
  minutes: string
  seconds: string
  /** A photo picked now, not uploaded yet */
  photo: PreparedPhoto | null
  /** The photo already saved with the session */
  savedPhotoPath: string | null
  /** The date is only a guess (the photo file had no capture date) */
  dateUnsure: boolean
  error?: string
}

export type SessionInput = Omit<
  ExerciseSession,
  'id' | 'photoPath' | 'createdAt'
>

export function emptyDraft(day: string, kind: ExerciseKind = 'walk'): Draft {
  return {
    key: crypto.randomUUID(),
    day,
    kind,
    km: '',
    hours: '',
    minutes: '',
    seconds: '',
    photo: null,
    savedPhotoPath: null,
    dateUnsure: false,
  }
}

export function draftFromSession(s: ExerciseSession): Draft {
  const text = (n: number) => (n ? String(n) : '')
  return {
    ...emptyDraft(s.day, s.kind),
    id: s.id,
    km: String(s.km),
    hours: text(Math.floor(s.seconds / 3600)),
    minutes: text(Math.floor((s.seconds % 3600) / 60)),
    seconds: text(s.seconds % 60),
    savedPhotoPath: s.photoPath,
  }
}

const whole = (text: string) => {
  const t = text.trim()
  if (t === '') return 0
  return /^\d{1,3}$/.test(t) ? Number(t) : NaN
}

/** Check a row; returns the values to save or what the person has to fix. */
export function parseDraft(
  draft: Draft,
  today: string
): { value: SessionInput } | { error: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.day)) return { error: 'ใส่วันที่' }
  if (draft.day > today) return { error: 'วันที่เป็นวันในอนาคต' }

  const kmText = draft.km.trim().replace(',', '.')
  const km = /^\d*\.?\d+$|^\d+\.$/.test(kmText) ? Number(kmText) : NaN
  const rounded = Math.round(km * 100) / 100
  if (!(rounded > 0)) return { error: 'ใส่ระยะทางเป็นกิโลเมตร เช่น 5.2' }
  if (rounded > 500) return { error: 'ระยะทางเกิน 500 กม. ลองเช็กอีกครั้ง' }

  const h = whole(draft.hours)
  const m = whole(draft.minutes)
  const s = whole(draft.seconds)
  const total = h * 3600 + m * 60 + s
  if (Number.isNaN(total)) return { error: 'เวลาต้องเป็นตัวเลขจำนวนเต็ม' }
  if (s > 59) return { error: 'วินาทีต้องไม่เกิน 59' }
  if (total <= 0) return { error: 'ใส่เวลาที่ใช้' }
  if (total > 48 * 3600) return { error: 'เวลาเกิน 48 ชม. ลองเช็กอีกครั้ง' }

  return {
    value: { day: draft.day, kind: draft.kind, km: rounded, seconds: total },
  }
}
