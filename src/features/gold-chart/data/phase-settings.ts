import { DEFAULT_PHASE_PARAMS, type PhaseParams } from '../lib/phases'

/** Shared with the chart page: "Price Delivery" switch and its parameters. */
export const PHASE_STORAGE_KEY = 'gold-chart.price-delivery'

export type PhaseSettings = { show: boolean; params: PhaseParams }

export function loadPhaseSettings(): PhaseSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(PHASE_STORAGE_KEY) ?? '{}')
    return {
      show: saved.show ?? true,
      params: { ...DEFAULT_PHASE_PARAMS, ...saved.params },
    }
  } catch {
    return { show: true, params: DEFAULT_PHASE_PARAMS }
  }
}
