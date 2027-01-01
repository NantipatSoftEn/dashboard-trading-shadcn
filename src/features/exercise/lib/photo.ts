import { toDayKey } from '@/features/calendar/lib/daily'
import { readCaptureDay } from './exif'

const MAX_SIDE = 1600
const QUALITY = 0.8
/** EXIF sits near the start of the file */
const EXIF_SCAN_BYTES = 1024 * 1024

export type PreparedPhoto = { blob: Blob; previewUrl: string }

/** The day to prefill for a photo, and whether it is the real capture date. */
export async function photoDay(
  file: File
): Promise<{ day: string; sure: boolean }> {
  const head = await file.slice(0, EXIF_SCAN_BYTES).arrayBuffer()
  const captured = readCaptureDay(head)
  if (captured) return { day: captured, sure: true }
  return {
    day: toDayKey(new Date(file.lastModified).toISOString()),
    sure: false,
  }
}

/**
 * Shrink a photo to a JPEG of at most 1600 px. Redrawing also drops the
 * location and other metadata from the stored copy.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', QUALITY)
  )
  if (!blob) throw new Error('ย่อรูปไม่สำเร็จ')
  return { blob, previewUrl: URL.createObjectURL(blob) }
}
