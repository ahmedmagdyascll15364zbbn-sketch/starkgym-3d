export const CAIRO_TZ = 'Africa/Cairo'

/**
 * Returns today's calendar date in Africa/Cairo timezone as YYYY-MM-DD.
 */
export function getCairoDateString(date: Date | string = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

/**
 * Returns a human-readable Arabic date label in Africa/Cairo timezone.
 */
export function formatCairoDateAr(date: Date | string): string {
  const d = typeof date === 'string' ? (date.length === 10 ? new Date(`${date}T12:00:00Z`) : new Date(date)) : date
  if (Number.isNaN(d.getTime())) return String(date)
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: CAIRO_TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

/**
 * Returns a compact Arabic day/month label for charts.
 */
export function formatCairoShortDateAr(dateStr: string): string {
  const d = dateStr.length === 10 ? new Date(`${dateStr}T12:00:00Z`) : new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: CAIRO_TZ,
    day: 'numeric',
    month: 'short',
  }).format(d)
}

/**
 * Returns time in HH:MM AM/PM (Arabic) in Africa/Cairo timezone.
 */
export function formatCairoTimeAr(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: CAIRO_TZ,
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

/**
 * Full Cairo date + time for audit logs and analytics tables.
 */
export function formatCairoDateTimeAr(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return String(date)
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

/**
 * Validates YYYY-MM-DD strict calendar string.
 */
export function isValidYMD(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/**
 * Day difference: targetYmd - baseYmd in whole calendar days.
 */
export function diffCairoDays(targetYmd: string, baseYmd: string = getCairoDateString()): number {
  const t = new Date(`${targetYmd}T00:00:00Z`).getTime()
  const b = new Date(`${baseYmd}T00:00:00Z`).getTime()
  if (Number.isNaN(t) || Number.isNaN(b)) return NaN
  return Math.round((t - b) / (1000 * 60 * 60 * 24))
}

/**
 * Adds N days to a YYYY-MM-DD string.
 */
export function addDaysYMD(ymd: string, days: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

/**
 * Checks whether today (Cairo) is within [start, end] inclusive.
 */
export function isSubscriptionCurrentCairo(startYmd: string, endYmd: string): boolean {
  if (!isValidYMD(startYmd) || !isValidYMD(endYmd)) return false
  const today = getCairoDateString()
  return today >= startYmd && today <= endYmd
}

/**
 * Builds a compact timestamp stamp for backup tab names: YYYYMMDD_HHmmss.
 */
export function getBackupStamp(): string {
  const d = new Date()
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('year')}${get('month')}${get('day')}_${get('hour')}${get('minute')}${get('second')}`
}
