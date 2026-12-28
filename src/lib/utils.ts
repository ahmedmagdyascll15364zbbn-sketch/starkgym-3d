import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNum(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return '0'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n)
}

/**
 * Generates an Excel-friendly CSV with UTF-8 BOM so Arabic text renders properly.
 */
export function downloadArabicCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val)
    const needsQuotes = /[",\n\r]/.test(str)
    const safe = str.replace(/"/g, '""')
    return needsQuotes ? `"${safe}"` : safe
  }
  const csvLines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))]
  const bom = '\uFEFF'
  const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Computes Mifflin-St Jeor daily calorie estimate & protein target.
 */
export function calculateDailyTargets(stats: {
  weight_kg: number
  height_cm: number
  age: number
  activity_level: 'قليل' | 'متوسط' | 'عالي'
  goal: 'تنشيف' | 'تضخيم' | 'ثبات'
  gender?: 'ذكر' | 'أنثى' | ''
}): { dailyCalories: number; dailyProtein: number } {
  const isFemale = stats.gender === 'أنثى'
  const bmr = 10 * stats.weight_kg + 6.25 * stats.height_cm - 5 * stats.age + (isFemale ? -161 : 5)
  const factor = stats.activity_level === 'عالي' ? 1.725 : stats.activity_level === 'متوسط' ? 1.55 : 1.3
  const tdee = bmr * factor
  const adjusted =
    stats.goal === 'تنشيف' ? tdee - 450 : stats.goal === 'تضخيم' ? tdee + 350 : tdee
  const dailyCalories = Math.max(1200, Math.round(adjusted / 10) * 10)
  const proteinPerKg = stats.goal === 'تنشيف' ? 2.1 : stats.goal === 'تضخيم' ? 1.9 : 1.7
  const dailyProtein = Math.max(60, Math.round(stats.weight_kg * proteinPerKg))
  return { dailyCalories, dailyProtein }
}

export function roleLabelAr(role: 'owner' | 'full' | 'readonly'): string {
  if (role === 'owner') return 'المالك'
  if (role === 'full') return 'صلاحية كاملة'
  return 'قراءة فقط'
}
