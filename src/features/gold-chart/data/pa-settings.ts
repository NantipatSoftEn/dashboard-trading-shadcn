import { useCallback, useState } from 'react'
import {
  DEFAULT_PA_PARAMS,
  MAX_PA_LOOKAHEAD,
  type PaParams,
} from '../lib/pa-reversals'

const STORAGE_KEY = 'gold-stats.pa'

export const PA_TIMEFRAMES = ['H1', 'H4', 'D1'] as const
export type PaTimeframe = (typeof PA_TIMEFRAMES)[number]

export type PaSettings = PaParams & { tf: PaTimeframe }

export const DEFAULT_PA_SETTINGS: PaSettings = {
  ...DEFAULT_PA_PARAMS,
  tf: 'H4',
}

function load(): PaSettings {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    const num = (v: unknown, lo: number, hi: number, d: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d
    return {
      tf: PA_TIMEFRAMES.includes(s.tf) ? s.tf : DEFAULT_PA_SETTINGS.tf,
      bodyAtr: num(s.bodyAtr, 0, 10, DEFAULT_PA_SETTINGS.bodyAtr),
      lookahead: num(
        s.lookahead,
        1,
        MAX_PA_LOOKAHEAD,
        DEFAULT_PA_SETTINGS.lookahead
      ),
    }
  } catch {
    return DEFAULT_PA_SETTINGS
  }
}

/** Timeframe, body size and window of the "PA กลับตัว" tab, kept in this browser. */
export function usePaSettings() {
  const [settings, setSettings] = useState(load)
  const update = useCallback((next: Partial<PaSettings>) => {
    setSettings((s) => {
      const merged = { ...s, ...next }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }, [])
  return [settings, update] as const
}
