import { rpc } from './supabase'
import type { MemberProfileStats, MemberRecord, MemberSessionInfo } from './types'

export type Member = MemberRecord

const ATTEMPTS_KEY = 'starkgym_gate_attempts_v1'
const MEMBER_SESSION_KEY = 'starkgym_member_token_v1'
const MEMBER_STATS_KEY = 'starkgym_member_stats_v1'
const ADMIN_SESSION_KEY = 'starkgym_admin_token_v1'

export const MAX_ATTEMPTS = 5
export const WINDOW_MS = 5 * 60 * 1000 // 5 minutes

interface AttemptLog {
  timestamps: number[]
}

export function getRateLimitStatus(): {
  blocked: boolean
  remainingAttempts: number
  retryAfterSeconds: number
} {
  if (typeof window === 'undefined') {
    return { blocked: false, remainingAttempts: MAX_ATTEMPTS, retryAfterSeconds: 0 }
  }
  const now = Date.now()
  let timestamps: number[] = []
  try {
    const raw = window.localStorage.getItem(ATTEMPTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AttemptLog
      if (Array.isArray(parsed.timestamps)) {
        timestamps = parsed.timestamps.filter((t) => now - t < WINDOW_MS)
      }
    }
  } catch {
    timestamps = []
  }

  const remainingAttempts = Math.max(0, MAX_ATTEMPTS - timestamps.length)
  if (timestamps.length >= MAX_ATTEMPTS) {
    const oldest = Math.min(...timestamps)
    const retryAfterSeconds = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000))
    return { blocked: true, remainingAttempts: 0, retryAfterSeconds }
  }
  return { blocked: false, remainingAttempts, retryAfterSeconds: 0 }
}

export function recordFailedAttempt(): void {
  if (typeof window === 'undefined') return
  const now = Date.now()
  let timestamps: number[] = []
  try {
    const raw = window.localStorage.getItem(ATTEMPTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AttemptLog
      if (Array.isArray(parsed.timestamps)) {
        timestamps = parsed.timestamps.filter((t) => now - t < WINDOW_MS)
      }
    }
  } catch {
    timestamps = []
  }
  timestamps.push(now)
  window.localStorage.setItem(ATTEMPTS_KEY, JSON.stringify({ timestamps }))
}

export function clearFailedAttempts(): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(ATTEMPTS_KEY)
}

export async function verifyMemberAccess(code: string): Promise<{
  session: MemberSessionInfo | null
  error: string | null
}> {
  const limit = getRateLimitStatus()
  if (limit.blocked) {
    const mins = Math.ceil(limit.retryAfterSeconds / 60)
    return {
      session: null,
      error: `تم تجاوز الحد الأقصى للمحاولات (${MAX_ATTEMPTS} محاولات). حاول مرة أخرى بعد ${mins} دقيقة.`,
    }
  }

  const { data, error } = await rpc<MemberSessionInfo>('verify_member_code', { code })
  if (error || !data) {
    recordFailedAttempt()
    return { session: null, error: error?.message ?? 'تعذر التحقق من الكود.' }
  }

  clearFailedAttempts()
  saveMemberToken(data.token)
  return { session: data, error: null }
}

export function saveMemberToken(token: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(MEMBER_SESSION_KEY, token)
}

export function loadMemberToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(MEMBER_SESSION_KEY)
}

export function clearMemberToken(): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(MEMBER_SESSION_KEY)
}

export function saveAdminToken(token: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(ADMIN_SESSION_KEY, token)
}

export function loadAdminToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(ADMIN_SESSION_KEY)
}

export function clearAdminToken(): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(ADMIN_SESSION_KEY)
}

const DEFAULT_STATS: MemberProfileStats = {
  weight_kg: 84.8,
  height_cm: 178,
  age: 27,
  activity_level: 'متوسط',
  goal: 'تنشيف',
  gender: 'ذكر',
}

export function loadSavedMemberStats(memberCode: string): MemberProfileStats {
  if (typeof window === 'undefined') return DEFAULT_STATS
  try {
    const raw = window.localStorage.getItem(`${MEMBER_STATS_KEY}_${memberCode}`)
    if (!raw) return DEFAULT_STATS
    const parsed = JSON.parse(raw) as Partial<MemberProfileStats>
    return { ...DEFAULT_STATS, ...parsed }
  } catch {
    return DEFAULT_STATS
  }
}

export function saveMemberStats(memberCode: string, stats: MemberProfileStats): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(`${MEMBER_STATS_KEY}_${memberCode}`, JSON.stringify(stats))
}
