import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSession, supabase, tradingDb } from '@/lib/supabase'
import { type Goal } from '../lib/calories'
import { type SessionInput } from '../lib/draft'
import { type ExerciseKind, type ExerciseSession } from '../lib/sessions'

const BUCKET = 'exercise-photos'
const PAGE_SIZE = 1000
const SIGNED_URL_SECONDS = 3600

const SESSIONS_KEY = ['exercise', 'sessions']
const GOALS_KEY = ['exercise', 'goals']

export function describeExerciseError(error: unknown): string {
  const err = error as { code?: string; message?: string }
  if (['PGRST205', '42P01', '42703', 'PGRST204'].includes(err?.code ?? '')) {
    return 'ตารางของหน้านี้ใน Supabase ยังไม่ครบ (migration 20270102100000_trading_exercise.sql และ 20270102210000_exercise_calorie_goal.sql)'
  }
  if (err?.code === '42501' || /row-level security/i.test(err?.message ?? '')) {
    return 'บัญชีนี้ไม่มีสิทธิ์บันทึกข้อมูลออกกำลังกาย'
  }
  return err?.message ?? 'เชื่อมต่อข้อมูลไม่สำเร็จ'
}

async function fetchSessions(): Promise<ExerciseSession[]> {
  const rows: ExerciseSession[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await tradingDb
      .from('exercise_sessions')
      .select(
        'id, day, kind, distance_km, duration_sec, photo_path, created_at'
      )
      .order('day')
      .order('created_at')
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(
      ...data.map((r) => ({
        id: r.id as string,
        day: r.day as string,
        kind: r.kind as ExerciseKind,
        km: Number(r.distance_km),
        seconds: Number(r.duration_sec),
        photoPath: (r.photo_path as string | null) ?? null,
        createdAt: r.created_at as string,
      }))
    )
    if (data.length < PAGE_SIZE) break
  }
  return rows
}

export function useExerciseSessions() {
  return useQuery({ queryKey: SESSIONS_KEY, queryFn: fetchSessions })
}

export type ExerciseGoals = {
  weightKg: number
  current: Goal
  /** Finished goals, newest first */
  finished: Goal[]
}

/** Goals and body weight, or null until the first goal is set. */
export function useExerciseGoals() {
  return useQuery({
    queryKey: GOALS_KEY,
    queryFn: async (): Promise<ExerciseGoals | null> => {
      const [settings, goals] = await Promise.all([
        tradingDb.from('exercise_settings').select('weight_kg').maybeSingle(),
        tradingDb
          .from('exercise_goals')
          .select('id, goal_kcal, started_at, final_kcal, reached_day')
          .order('started_at', { ascending: false }),
      ])
      if (settings.error) throw settings.error
      if (goals.error) throw goals.error
      const [current, ...finished] = goals.data.map((r) => ({
        id: r.id as string,
        goalKcal: Number(r.goal_kcal),
        startedAt: r.started_at as string,
        finalKcal: r.final_kcal === null ? null : Number(r.final_kcal),
        reachedDay: r.reached_day as string | null,
      }))
      if (!current || settings.data?.weight_kg == null) return null
      return { weightKg: Number(settings.data.weight_kg), current, finished }
    },
  })
}

async function userId(): Promise<string> {
  const session = await getSession()
  if (!session) throw new Error('หมดเวลาเข้าสู่ระบบ ลองล็อกอินใหม่')
  return session.user.id
}

export type SaveGoalArgs = {
  goalKcal: number
  weightKg: number
  /** Edit this goal in place */
  editId?: string
  /** Close this reached goal and start a new one from zero */
  finish?: { id: string; kcal: number; reachedDay: string | null }
}

export function useSaveGoal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (args: SaveGoalArgs) => {
      // Close the old goal before the new weight is saved. It only stops being
      // the current goal once the new row exists, so a retry is safe.
      if (args.finish) {
        const { error } = await tradingDb
          .from('exercise_goals')
          .update({
            final_kcal: Math.round(args.finish.kcal),
            reached_day: args.finish.reachedDay,
          })
          .eq('id', args.finish.id)
        if (error) throw error
      }
      const settings = await tradingDb.from('exercise_settings').upsert({
        user_id: await userId(),
        weight_kg: args.weightKg,
        updated_at: new Date().toISOString(),
      })
      if (settings.error) throw settings.error

      const table = tradingDb.from('exercise_goals')
      const { error } = args.editId
        ? await table.update({ goal_kcal: args.goalKcal }).eq('id', args.editId)
        : await table.insert(
            args.finish
              ? { goal_kcal: args.goalKcal }
              : { goal_kcal: args.goalKcal, started_at: '-infinity' }
          )
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: GOALS_KEY }),
    onError: (e) => toast.error(describeExerciseError(e)),
  })
}

/** A leftover photo only wastes space, so a failed clean-up is not an error. */
async function removePhoto(path: string) {
  await supabase.storage.from(BUCKET).remove([path])
}

export type SaveArgs = {
  /** Set when editing */
  id?: string
  input: SessionInput
  /** A new photo to upload */
  photo: Blob | null
  /** The saved photo to keep when there is no new one */
  keepPath: string | null
  /** The photo path stored before this save */
  oldPath: string | null
}

/** Save one session. Callers show the error next to the row it belongs to. */
export async function saveSession(args: SaveArgs) {
  let path = args.keepPath
  if (args.photo) {
    path = `${await userId()}/${crypto.randomUUID()}.jpg`
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, args.photo, { contentType: 'image/jpeg' })
    if (error) throw error
  }
  const row = {
    day: args.input.day,
    kind: args.input.kind,
    distance_km: args.input.km,
    duration_sec: args.input.seconds,
    photo_path: path,
  }
  const table = tradingDb.from('exercise_sessions')
  const { error } = args.id
    ? await table.update(row).eq('id', args.id)
    : await table.insert(row)
  if (error) {
    if (args.photo && path) await removePhoto(path)
    throw error
  }
  if (args.oldPath && args.oldPath !== path) await removePhoto(args.oldPath)
}

export function useReloadSessions() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY })
}

export function useDeleteSession() {
  const reload = useReloadSessions()
  return useMutation({
    mutationFn: async (session: ExerciseSession) => {
      const { error } = await tradingDb
        .from('exercise_sessions')
        .delete()
        .eq('id', session.id)
      if (error) throw error
      if (session.photoPath) await removePhoto(session.photoPath)
    },
    onSuccess: async () => {
      await reload()
      toast.success('ลบแล้ว')
    },
    onError: (e) => toast.error(describeExerciseError(e)),
  })
}

/** Short-lived links to private photos, by storage path. */
export function usePhotoUrls(paths: string[]) {
  return useQuery({
    queryKey: ['exercise', 'photo-urls', paths],
    enabled: paths.length > 0,
    staleTime: (SIGNED_URL_SECONDS / 2) * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUrls(paths, SIGNED_URL_SECONDS)
      if (error) throw error
      const urls: Record<string, string> = {}
      for (const item of data) {
        if (item.path && item.signedUrl) urls[item.path] = item.signedUrl
      }
      return urls
    },
  })
}
