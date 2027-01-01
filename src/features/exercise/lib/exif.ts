/**
 * Read the day a photo was taken from its EXIF data (DateTimeOriginal).
 * Works on the raw bytes, so it covers JPEG and HEIC. The camera writes local
 * time, so the date is used as it is. Returns null when there is none.
 */
export function readCaptureDay(buffer: ArrayBuffer): string | null {
  const bytes = new Uint8Array(buffer)
  // "Exif\0\0" followed by a TIFF header
  for (let i = 0; i + 14 <= bytes.length; i++) {
    if (
      bytes[i] === 0x45 &&
      bytes[i + 1] === 0x78 &&
      bytes[i + 2] === 0x69 &&
      bytes[i + 3] === 0x66 &&
      bytes[i + 4] === 0 &&
      bytes[i + 5] === 0
    ) {
      const day = readTiff(new DataView(buffer, i + 6))
      if (day) return day
    }
  }
  return null
}

const EXIF_IFD = 0x8769
const DATE_TIME_ORIGINAL = 0x9003
const DATE_TIME_DIGITIZED = 0x9004

function readTiff(view: DataView): string | null {
  try {
    const order = view.getUint16(0)
    if (order !== 0x4949 && order !== 0x4d4d) return null
    const little = order === 0x4949
    if (view.getUint16(2, little) !== 42) return null

    const findTag = (ifd: number, tag: number): number | null => {
      const count = view.getUint16(ifd, little)
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12
        if (view.getUint16(entry, little) === tag) {
          return view.getUint32(entry + 8, little)
        }
      }
      return null
    }

    const exifIfd = findTag(view.getUint32(4, little), EXIF_IFD)
    if (exifIfd === null) return null
    for (const tag of [DATE_TIME_ORIGINAL, DATE_TIME_DIGITIZED]) {
      const at = findTag(exifIfd, tag)
      if (at === null) continue
      let text = ''
      for (let i = 0; i < 10; i++) {
        text += String.fromCharCode(view.getUint8(at + i))
      }
      const day = toDay(text)
      if (day) return day
    }
  } catch {
    // An offset pointed outside the data: treat as no date
  }
  return null
}

/** "2026:12:31" → "2026-12-31"; rejects blanks like "0000:00:00". */
function toDay(text: string): string | null {
  const match = /^(\d{4}):(\d{2}):(\d{2})$/.exec(text)
  if (!match) return null
  const day = `${match[1]}-${match[2]}-${match[3]}`
  const date = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || match[1] < '1990') return null
  return date.toISOString().slice(0, 10) === day ? day : null
}
