import crypto from 'node:crypto'
import type { AdminRole } from './types'

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(`starkgym-dev-secret:${process.cwd()}`).digest('hex')

interface SessionPayload {
  kind: 'member' | 'admin'
  sub: string
  role?: AdminRole
  exp: number
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url')
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function sign(data: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url')
}

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlHours = 24): {
  token: string
  expires_at: string
} {
  const exp = Date.now() + ttlHours * 60 * 60 * 1000
  const body = base64UrlEncode(JSON.stringify({ ...payload, exp }))
  const sig = sign(body)
  return {
    token: `${body}.${sig}`,
    expires_at: new Date(exp).toISOString(),
  }
}

export function verifySessionToken(
  token: string | undefined | null,
  expectedKind?: 'member' | 'admin',
): SessionPayload | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, sig] = parts
  const expectedSig = sign(body)
  if (sig.length !== expectedSig.length) return null
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null
  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as SessionPayload
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null
    if (expectedKind && parsed.kind !== expectedKind) return null
    return parsed
  } catch {
    return null
  }
}
