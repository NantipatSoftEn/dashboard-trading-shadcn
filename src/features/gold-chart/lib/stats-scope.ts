/**
 * What the /gold-stats page counts (agreed 2026-12-11): one time range for the whole
 * page, and an optional price delivery phase filter. Pure functions, no React.
 */
import { type PhaseBar } from './phases'

const DAY = 86400

export const STATS_PRESETS = ['all', '10y', '5y', '1y'] as const
export type StatsPreset = (typeof STATS_PRESETS)[number]
export const STATS_PRESET_LABEL: Record<StatsPreset, string> = {
  all: 'ทั้งหมด',
  '10y': '10 ปี',
  '5y': '5 ปี',
  '1y': '1 ปี',
}

export type StatsRange =
  | { kind: 'preset'; preset: StatsPreset }
  /** The last n months/years up to the newest bar */
  | { kind: 'last'; n: number; unit: 'month' | 'year' }
  /** Broker dates YYYY-MM-DD, both days included */
  | { kind: 'dates'; from?: string; to?: string }

export const DEFAULT_STATS_RANGE: StatsRange = { kind: 'preset', preset: 'all' }

/** Same calendar day `months` earlier, in broker time (read as UTC). */
function monthsBefore(t: number, months: number) {
  const d = new Date(t * 1000)
  const target = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, 1)
  )
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate()
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay))
  return target.getTime() / 1000
}

const dayStart = (t: number) => t - (((t % DAY) + DAY) % DAY)
const dateKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 1000
}

/** Broker-time bounds of a range; undefined = open end. `lastServer` = newest bar. */
export function statsBounds(
  range: StatsRange,
  lastServer: number
): [number | undefined, number | undefined] {
  if (range.kind === 'dates')
    return [
      range.from ? dateKey(range.from) : undefined,
      range.to ? dateKey(range.to) + DAY - 1 : undefined,
    ]
  const months =
    range.kind === 'last'
      ? range.n * (range.unit === 'year' ? 12 : 1)
      : range.preset === 'all'
        ? 0
        : Number(range.preset.slice(0, -1)) * 12
  if (months <= 0) return [undefined, undefined]
  // From the start of that day, so a group that starts on it is counted
  return [dayStart(monthsBefore(lastServer, months)), undefined]
}

export function parseStatsRange(v: unknown): StatsRange {
  const r = v as Partial<StatsRange> | null
  if (r?.kind === 'preset' && STATS_PRESETS.includes(r.preset as StatsPreset))
    return { kind: 'preset', preset: r.preset as StatsPreset }
  if (
    r?.kind === 'last' &&
    typeof r.n === 'number' &&
    r.n > 0 &&
    (r.unit === 'month' || r.unit === 'year')
  )
    return { kind: 'last', n: r.n, unit: r.unit }
  const isKey = (k: unknown) =>
    typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k)
  if (r?.kind === 'dates' && (isKey(r.from) || isKey(r.to)))
    return {
      kind: 'dates',
      from: isKey(r.from) ? r.from : undefined,
      to: isKey(r.to) ? r.to : undefined,
    }
  return DEFAULT_STATS_RANGE
}

export const PHASE_FILTERS = [
  'all',
  'consolidation',
  'expansion-up',
  'expansion-down',
  'retracement-up',
  'retracement-down',
  'reversal-up',
  'reversal-down',
] as const
export type PhaseFilter = (typeof PHASE_FILTERS)[number]

export const PHASE_FILTER_LABEL: Record<PhaseFilter, string> = {
  all: 'ทุกเฟส',
  consolidation: 'พักตัว',
  'expansion-up': 'ขยายตัว ▲',
  'expansion-down': 'ขยายตัว ▼',
  'retracement-up': 'ย่อตัวในขาขึ้น',
  'retracement-down': 'ย่อตัวในขาลง',
  'reversal-up': 'กลับตัวจากขาขึ้น',
  'reversal-down': 'กลับตัวจากขาลง',
}

/** Filter key of a bar's phase. */
export function phaseKey(p: PhaseBar): Exclude<PhaseFilter, 'all'> {
  if (p.phase === 'consolidation' || p.dir === 0) return 'consolidation'
  return `${p.phase}-${p.dir > 0 ? 'up' : 'down'}`
}

export type PhaseMode = 'known' | 'hindsight'

/**
 * The phase each bar is counted under.
 * - known: the phase as it was known when the previous bar closed (what a trader saw
 *   when the bar opened); null for the first bar.
 * - hindsight: the bar's own phase with later bars known, as coloured on the chart.
 */
export function phaseForBars(
  mode: PhaseMode,
  known: PhaseBar[],
  hindsight: PhaseBar[]
): (PhaseBar | null)[] {
  return mode === 'hindsight'
    ? hindsight
    : known.map((_, i) => (i > 0 ? known[i - 1] : null))
}

/** Keeps bars whose phase matches the filter; undefined when everything is kept. */
export function phaseKeep(
  filter: PhaseFilter,
  phases: (PhaseBar | null)[]
): ((index: number) => boolean) | undefined {
  if (filter === 'all') return undefined
  return (i) => {
    const p = phases[i]
    return !!p && phaseKey(p) === filter
  }
}
