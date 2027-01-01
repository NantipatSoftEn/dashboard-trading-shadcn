import { type ExerciseKind, type ExerciseSession } from './sessions'

/** Faster than this over a whole round is a typing mistake, not a walk or run. */
const MAX_KMH: Record<ExerciseKind, number> = { walk: 15, run: 30 }

type Effort = Pick<ExerciseSession, 'kind' | 'km' | 'seconds'>

export function isSpeedPossible({ kind, km, seconds }: Effort) {
  return (km / seconds) * 3600 <= MAX_KMH[kind]
}

/**
 * Calories burned in one round, or null when its speed can't be real.
 * ACSM equations for level ground: VO2 (ml/kg/min) = 3.5 + 0.1 × speed for
 * walking, 3.5 + 0.2 × speed for running, speed in m/min, 5 kcal per litre of
 * oxygen. Includes what the body burns at rest, like most watches show.
 */
export function sessionKcal(session: Effort, weightKg: number): number | null {
  if (!isSpeedPossible(session)) return null
  const minutes = session.seconds / 60
  const speed = (session.km * 1000) / minutes
  const vo2 = 3.5 + (session.kind === 'run' ? 0.2 : 0.1) * speed
  return (vo2 * weightKg * minutes) / 200
}

/** Rounds with an impossible speed are left out. */
export function sumKcal(sessions: Effort[], weightKg: number): number {
  return sessions.reduce((sum, s) => sum + (sessionKcal(s, weightKg) ?? 0), 0)
}

const kcalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function formatKcal(kcal: number) {
  return kcalFormat.format(kcal)
}

/** Whole percent, rounded down so 100% only shows once the goal is reached. */
export function goalProgress(kcal: number, goalKcal: number) {
  const done = Math.round(kcal)
  return {
    percent: Math.floor((done / goalKcal) * 100),
    left: Math.max(0, goalKcal - done),
  }
}

export type Goal = {
  id: string
  goalKcal: number
  /** ISO time, or '-infinity' for the first goal, which counts every round */
  startedAt: string
  finalKcal: number | null
  reachedDay: string | null
}

/** The rounds recorded since this goal started. */
export function sessionsOfGoal(sessions: ExerciseSession[], goal: Goal) {
  const start = Date.parse(goal.startedAt)
  if (Number.isNaN(start)) return sessions
  return sessions.filter((s) => Date.parse(s.createdAt) >= start)
}

/** Day of the round that took the total to the goal; sessions come in day order. */
export function reachedDay(
  sessions: ExerciseSession[],
  weightKg: number,
  goalKcal: number
): string | null {
  let sum = 0
  for (const s of sessions) {
    sum += sessionKcal(s, weightKg) ?? 0
    if (Math.round(sum) >= goalKcal) return s.day
  }
  return null
}
