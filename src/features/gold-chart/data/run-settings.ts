import { useCallback, useState } from 'react'
import {
  DEFAULT_LOOKAHEAD,
  DEFAULT_RUN_RULES,
  RUN_RANGES,
  type RunRange,
  type RunRule,
} from '../lib/runs'

const STORAGE_KEY = 'gold-chart.run-stats'

export type RunStatsSettings = {
  rules: RunRule[]
  lookahead: number
  range: RunRange
}

function load(): RunStatsSettings {
  const fallback: RunStatsSettings = {
    rules: DEFAULT_RUN_RULES,
    lookahead: DEFAULT_LOOKAHEAD,
    range: 'all',
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return {
      rules: Array.isArray(saved.rules) ? saved.rules : fallback.rules,
      lookahead:
        typeof saved.lookahead === 'number'
          ? saved.lookahead
          : fallback.lookahead,
      range: RUN_RANGES.includes(saved.range) ? saved.range : fallback.range,
    }
  } catch {
    return fallback
  }
}

/** Rules, window and range of the card, kept in this browser. */
export function useRunStatsSettings() {
  const [settings, setSettings] = useState(load)
  const update = useCallback((next: Partial<RunStatsSettings>) => {
    setSettings((s) => {
      const merged = { ...s, ...next }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      return merged
    })
  }, [])
  return [settings, update] as const
}
