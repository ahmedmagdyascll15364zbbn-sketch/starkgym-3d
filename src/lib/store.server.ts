import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import {
  diffCairoDays,
  formatCairoShortDateAr,
  getBackupStamp,
  getCairoDateString,
  isSubscriptionCurrentCairo,
  isValidYMD,
  addDaysYMD,
} from './cairo-time'
import { createSessionToken, verifySessionToken } from './session.server'
import {
  SHEET_TABS,
  appendRow,
  deleteTab,
  ensureWorkoutTabs,
  getStorageMeta,
  listBackupsMeta,
  readTab,
  saveBackupsMeta,
  serializers,
  writeTab,
} from './sheets.server'
import type {
  AdminRecord,
  AdminRole,
  AdminSessionInfo,
  AnalyticsSummary,
  AuditLogRecord,
  BackupEntry,
  DataQualityIssue,
  ExpiringMember,
  FitnessGoal,
  MealAnalysisResult,
  MealLogRecord,
  MealStatus,
  MemberRecord,
  MemberSessionInfo,
  SafeAdmin,
  SubscriptionType,
  WeightLogRecord,
} from './types'

const MAX_BACKUPS = 10

function parseBool(v: string | undefined): boolean {
  return String(v).toLowerCase() === 'true' || v === '1'
}

function rowToMember(r: Record<string, string>): MemberRecord {
  const subType = r.subscription_type
  const subscription_type: SubscriptionType =
    subType === '3 شهور' || subType === 'سنة' ? subType : 'شهر'
  return {
    id: r.id ?? '',
    code: r.code ?? '',
    member_name: r.member_name ?? '',
    phone: r.phone ?? '',
    subscription_start_date: r.subscription_start_date ?? '',
    subscription_end_date: r.subscription_end_date ?? '',
    subscription_type,
    is_active: parseBool(r.is_active),
    created_at: r.created_at ?? '',
  }
}

function rowToAdmin(r: Record<string, string>): AdminRecord {
  const role: AdminRole =
    r.role === 'owner' || r.role === 'full' || r.role === 'readonly' ? r.role : 'readonly'
  return {
    id: r.id ?? '',
    username: r.username ?? '',
    display_name: r.display_name ?? '',
    role,
    passcode_hash: r.passcode_hash ?? '',
    is_active: parseBool(r.is_active),
    created_at: r.created_at ?? '',
  }
}

function toSafeAdmin(a: AdminRecord): SafeAdmin {
  return {
    id: a.id,
    username: a.username,
    display_name: a.display_name,
    role: a.role,
    is_active: a.is_active,
    created_at: a.created_at,
  }
}

function rowToMeal(r: Record<string, string>): MealLogRecord {
  let result: MealAnalysisResult | null = null
  if (r.result) {
    try {
      result = JSON.parse(r.result) as MealAnalysisResult
    } catch {
      result = null
    }
  }
  const goal: FitnessGoal = r.goal === 'تضخيم' || r.goal === 'ثبات' ? r.goal : 'تنشيف'
  const status: MealStatus = r.status === 'error' ? 'error' : 'success'
  return {
    id: r.id ?? '',
    member_code: r.member_code ?? '',
    member_name: r.member_name ?? '',
    food_name: r.food_name ?? '',
    calories: Number(r.calories) || 0,
    protein_g: Number(r.protein_g) || 0,
    carbs_g: Number(r.carbs_g) || 0,
    fat_g: Number(r.fat_g) || 0,
    weight_kg: Number(r.weight_kg) || 0,
    weight_g: r.weight_g ? Number(r.weight_g) : null,
    goal,
    status,
    error_detail: r.error_detail ?? '',
    result,
    created_at: r.created_at ?? '',
  }
}

function rowToAudit(r: Record<string, string>): AuditLogRecord {
  let details: AuditLogRecord['details'] = {}
  if (r.details) {
    try {
      details = JSON.parse(r.details) as AuditLogRecord['details']
    } catch {
      details = { summary: r.details }
    }
  }
  const admin_role: AdminRole =
    r.admin_role === 'owner' || r.admin_role === 'full' ? r.admin_role : 'readonly'
  return {
    id: r.id ?? '',
    member_id: r.member_id ?? '',
    member_code: r.member_code ?? '',
    admin_name: r.admin_name ?? '',
    admin_role,
    action: r.action ?? '',
    details,
    created_at: r.created_at ?? '',
  }
}

function rowToWeight(r: Record<string, string>): WeightLogRecord {
  return {
    id: r.id ?? '',
    member_code: r.member_code ?? '',
    weight_kg: Number(r.weight_kg) || 0,
    created_at: r.created_at ?? '',
  }
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`
}

async function getAllMembers(): Promise<MemberRecord[]> {
  return (await readTab(SHEET_TABS.members)).map(rowToMember)
}

async function getAllAdmins(): Promise<AdminRecord[]> {
  return (await readTab(SHEET_TABS.admins)).map(rowToAdmin)
}

async function getAllMeals(): Promise<MealLogRecord[]> {
  return (await readTab(SHEET_TABS.meal_logs)).map(rowToMeal)
}

async function writeAudit(entry: Omit<AuditLogRecord, 'id' | 'created_at'>): Promise<void> {
  const record: AuditLogRecord = {
    id: newId('aud'),
    created_at: new Date().toISOString(),
    ...entry,
  }
  await appendRow(SHEET_TABS.audit, serializers.auditToRow(record))
}

async function requireAdminSession(
  token: string,
  allowedRoles: AdminRole[] = ['owner', 'full', 'readonly'],
): Promise<AdminRecord> {
  const session = verifySessionToken(token, 'admin')
  if (!session) throw new Error('جلسة الإدارة غير صالحة أو منتهية. يرجى تسجيل الدخول مرة أخرى.')
  const admins = await getAllAdmins()
  const admin = admins.find((a) => a.id === session.sub && a.is_active)
  if (!admin) throw new Error('حساب المشرف غير متاح أو موقوف.')
  if (!allowedRoles.includes(admin.role)) {
    throw new Error('ليست لديك صلاحية لتنفيذ هذا الإجراء.')
  }
  return admin
}

function subscriptionDurationDays(type: SubscriptionType): number {
  if (type === 'سنة') return 365
  if (type === '3 شهور') return 90
  return 30
}

// =========================================================================
// Public / Member Actions
// =========================================================================

export async function verifyMemberCode(rawCode: string): Promise<MemberSessionInfo> {
  const code = rawCode.trim().toUpperCase()
  if (!code) throw new Error('يرجى إدخال كود الاشتراك.')
  const members = await getAllMembers()
  const member = members.find((m) => m.code.trim().toUpperCase() === code)
  if (!member) {
    throw new Error('كود الاشتراك غير مسجل. تأكد من الكود أو تواصل مع الإدارة.')
  }
  if (!member.is_active) {
    throw new Error('هذا الاشتراك موقوف حاليًا. يرجى مراجعة استقبال الجيم.')
  }
  if (!isSubscriptionCurrentCairo(member.subscription_start_date, member.subscription_end_date)) {
    const today = getCairoDateString()
    if (isValidYMD(member.subscription_start_date) && today < member.subscription_start_date) {
      throw new Error(`اشتراكك سيبدأ في ${member.subscription_start_date}.`)
    }
    if (isValidYMD(member.subscription_end_date) && today > member.subscription_end_date) {
      throw new Error(`انتهى اشتراكك بتاريخ ${member.subscription_end_date}. يرجى التجديد للمتابعة.`)
    }
    throw new Error('تواريخ الاشتراك غير صالحة. يرجى مراجعة الإدارة.')
  }
  const { token, expires_at } = createSessionToken({ kind: 'member', sub: member.code }, 24 * 7)
  return { member, token, expires_at }
}

export async function restoreMemberSession(token: string): Promise<MemberRecord | null> {
  const session = verifySessionToken(token, 'member')
  if (!session) return null
  const members = await getAllMembers()
  const member = members.find((m) => m.code.trim().toUpperCase() === session.sub.trim().toUpperCase())
  if (!member || !member.is_active) return null
  if (!isSubscriptionCurrentCairo(member.subscription_start_date, member.subscription_end_date)) {
    return null
  }
  return member
}

export async function logMealAttempt(input: {
  member_code: string
  member_name: string
  food_name: string
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  weight_kg: number
  weight_g: number | null
  goal: FitnessGoal
  status: MealStatus
  error_detail: string
  result: MealAnalysisResult | null
}): Promise<MealLogRecord> {
  const record: MealLogRecord = {
    id: newId('ml'),
    created_at: new Date().toISOString(),
    ...input,
  }
  await appendRow(SHEET_TABS.meal_logs, serializers.mealToRow(record))
  return record
}

export async function getMemberMealLogs(memberCode: string, limit = 100): Promise<MealLogRecord[]> {
  const norm = memberCode.trim().toUpperCase()
  const meals = await getAllMeals()
  return meals
    .filter((m) => m.member_code.trim().toUpperCase() === norm && m.status === 'success')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
}

export async function getMemberTodayTotals(memberCode: string): Promise<{
  date: string
  meals_count: number
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
}> {
  const norm = memberCode.trim().toUpperCase()
  const today = getCairoDateString()
  const meals = await getAllMeals()
  const todays = meals.filter(
    (m) =>
      m.member_code.trim().toUpperCase() === norm &&
      m.status === 'success' &&
      getCairoDateString(m.created_at) === today,
  )
  return {
    date: today,
    meals_count: todays.length,
    calories: Math.round(todays.reduce((s, m) => s + m.calories, 0)),
    protein_g: Math.round(todays.reduce((s, m) => s + m.protein_g, 0)),
    carbs_g: Math.round(todays.reduce((s, m) => s + m.carbs_g, 0)),
    fat_g: Math.round(todays.reduce((s, m) => s + m.fat_g, 0)),
  }
}

export async function getMemberWeightLogs(memberCode: string): Promise<WeightLogRecord[]> {
  const norm = memberCode.trim().toUpperCase()
  const rows = await readTab(SHEET_TABS.weight_logs)
  return rows
    .map(rowToWeight)
    .filter((w) => w.member_code.trim().toUpperCase() === norm)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/**
 * Logs a member's weight (30-300 kg). If a record already exists for today
 * in Africa/Cairo timezone, updates it instead of creating a duplicate row.
 */
export async function upsertMemberWeight(
  memberCode: string,
  weightKg: number,
): Promise<{ record: WeightLogRecord; updated: boolean; logs: WeightLogRecord[] }> {
  const norm = memberCode.trim().toUpperCase()
  if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 300) {
    throw new Error('يجب أن يكون الوزن بين 30 و 300 كجم.')
  }
  const rounded = Math.round(weightKg * 10) / 10
  const today = getCairoDateString()
  const allRows = (await readTab(SHEET_TABS.weight_logs)).map(rowToWeight)
  const existingIdx = allRows.findIndex(
    (w) => w.member_code.trim().toUpperCase() === norm && getCairoDateString(w.created_at) === today,
  )

  let record: WeightLogRecord
  let updated = false
  if (existingIdx >= 0) {
    record = {
      ...allRows[existingIdx],
      weight_kg: rounded,
      created_at: new Date().toISOString(),
    }
    allRows[existingIdx] = record
    updated = true
    await writeTab(SHEET_TABS.weight_logs, allRows.map(serializers.weightToRow))
  } else {
    record = {
      id: newId('wl'),
      member_code: norm,
      weight_kg: rounded,
      created_at: new Date().toISOString(),
    }
    allRows.push(record)
    await appendRow(SHEET_TABS.weight_logs, serializers.weightToRow(record))
  }

  const logs = allRows
    .filter((w) => w.member_code.trim().toUpperCase() === norm)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return { record, updated, logs }
}

// =========================================================================
// Admin Auth
// =========================================================================

export async function loginAdmin(passcode: string, username?: string): Promise<AdminSessionInfo> {
  const cleanPass = passcode.trim()
  if (!cleanPass) throw new Error('يرجى إدخال كود الدخول.')
  const admins = await getAllAdmins()
  const activeAdmins = admins.filter((a) => a.is_active)

  let matched: AdminRecord | undefined
  if (username && username.trim()) {
    const u = username.trim().toLowerCase()
    const candidate = activeAdmins.find((a) => a.username.toLowerCase() === u)
    if (candidate && (await bcrypt.compare(cleanPass, candidate.passcode_hash))) {
      matched = candidate
    }
  } else {
    // Allow passcode-only login matching StarkGym spec
    for (const candidate of activeAdmins) {
      if (await bcrypt.compare(cleanPass, candidate.passcode_hash)) {
        matched = candidate
        break
      }
    }
  }

  if (!matched) {
    throw new Error('كود الدخول غير صحيح أو الحساب غير مفعّل.')
  }

  const { token, expires_at } = createSessionToken(
    { kind: 'admin', sub: matched.id, role: matched.role },
    12,
  )
  return { admin: toSafeAdmin(matched), token, expires_at }
}

export async function restoreAdminSession(token: string): Promise<SafeAdmin | null> {
  try {
    const admin = await requireAdminSession(token)
    return toSafeAdmin(admin)
  } catch {
    return null
  }
}

export async function changeOwnPasscode(
  token: string,
  currentPasscode: string,
  newPasscode: string,
): Promise<{ success: true }> {
  const admin = await requireAdminSession(token)
  if (newPasscode.trim().length < 6) {
    throw new Error('كود الدخول الجديد يجب أن لا يقل عن 6 أحرف.')
  }
  const ok = await bcrypt.compare(currentPasscode.trim(), admin.passcode_hash)
  if (!ok) {
    throw new Error('كود الدخول الحالي غير صحيح.')
  }
  const hash = await bcrypt.hash(newPasscode.trim(), 10)
  const admins = await getAllAdmins()
  const updated = admins.map((a) => (a.id === admin.id ? { ...a, passcode_hash: hash } : a))
  await writeTab(SHEET_TABS.admins, updated.map(serializers.adminToRow))

  if (admin.role === 'owner') {
    const settings = await readTab(SHEET_TABS.settings)
    const idx = settings.findIndex((s) => s.key === 'owner_passcode_hash')
    if (idx >= 0) settings[idx] = { key: 'owner_passcode_hash', value: hash }
    else settings.push({ key: 'owner_passcode_hash', value: hash })
    await writeTab(SHEET_TABS.settings, settings)
  }

  await writeAudit({
    member_id: '',
    member_code: '-',
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: 'تغيير كود الدخول',
    details: { summary: `تم تحديث كود الدخول الخاص بحساب ${admin.username}`, before: null, after: null },
  })
  return { success: true }
}

// =========================================================================
// Analytics & Logs
// =========================================================================

export async function getAdminAnalytics(
  token: string,
  filters: {
    fromDate?: string
    toDate?: string
    memberCode?: string
    status?: 'all' | 'success' | 'error'
    page?: number
    pageSize?: number
    exportAll?: boolean
  } = {},
): Promise<{
  summary: AnalyticsSummary
  items: MealLogRecord[]
  total: number
  page: number
  pageSize: number
  storage: ReturnType<typeof getStorageMeta>
}> {
  await requireAdminSession(token)
  const members = await getAllMembers()
  const meals = await getAllMeals()
  const today = getCairoDateString()

  const activeSubs = members.filter(
    (m) => m.is_active && isSubscriptionCurrentCairo(m.subscription_start_date, m.subscription_end_date),
  )
  const expiringWeek = activeSubs.filter((m) => {
    const d = diffCairoDays(m.subscription_end_date, today)
    return d >= 0 && d <= 7
  })
  const todayMeals = meals.filter((m) => getCairoDateString(m.created_at) === today)
  const successfulMeals = meals.filter((m) => m.status === 'success' && m.calories > 0)
  const avgCalories =
    successfulMeals.length > 0
      ? Math.round(successfulMeals.reduce((s, m) => s + m.calories, 0) / successfulMeals.length)
      : 0

  // 7-day Cairo chart
  const daily_chart = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysYMD(today, -(6 - i))
    const dayMeals = meals.filter((m) => getCairoDateString(m.created_at) === date)
    const dayOk = dayMeals.filter((m) => m.status === 'success' && m.calories > 0)
    return {
      date,
      label: formatCairoShortDateAr(date),
      count: dayMeals.length,
      avg_calories:
        dayOk.length > 0 ? Math.round(dayOk.reduce((s, m) => s + m.calories, 0) / dayOk.length) : 0,
    }
  })

  // Apply filters
  const codeFilter = filters.memberCode?.trim().toUpperCase() ?? ''
  const filtered = meals
    .filter((m) => {
      const mealDate = getCairoDateString(m.created_at)
      if (filters.fromDate && mealDate < filters.fromDate) return false
      if (filters.toDate && mealDate > filters.toDate) return false
      if (codeFilter && !m.member_code.toUpperCase().includes(codeFilter)) return false
      if (filters.status && filters.status !== 'all' && m.status !== filters.status) return false
      return true
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const pageSize = filters.pageSize ?? 50
  const page = Math.max(1, filters.page ?? 1)
  const items = filters.exportAll ? filtered : filtered.slice((page - 1) * pageSize, page * pageSize)

  return {
    summary: {
      total_members: members.length,
      active_subscriptions: activeSubs.length,
      expiring_within_week: expiringWeek.length,
      total_analyses: meals.length,
      today_analyses: todayMeals.length,
      average_calories: avgCalories,
      daily_chart,
    },
    items,
    total: filtered.length,
    page,
    pageSize,
    storage: getStorageMeta(),
  }
}

// =========================================================================
// Members CRUD
// =========================================================================

export async function listMembers(token: string): Promise<MemberRecord[]> {
  await requireAdminSession(token)
  const members = await getAllMembers()
  return members.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function upsertMember(
  token: string,
  payload: {
    id?: string
    code: string
    member_name: string
    phone: string
    subscription_start_date: string
    subscription_end_date: string
    subscription_type: SubscriptionType
    is_active: boolean
  },
): Promise<MemberRecord> {
  const admin = await requireAdminSession(token, ['owner', 'full'])
  const members = await getAllMembers()
  const cleanCode = payload.code.trim().toUpperCase()
  const cleanName = payload.member_name.trim()

  if (!cleanCode || !cleanName) {
    throw new Error('كود العضو والاسم مطلوبان.')
  }
  const duplicate = members.find(
    (m) => m.code.trim().toUpperCase() === cleanCode && m.id !== payload.id,
  )
  if (duplicate) {
    throw new Error(`الكود "${cleanCode}" مستخدم بالفعل للعضو ${duplicate.member_name}.`)
  }

  if (payload.id) {
    const idx = members.findIndex((m) => m.id === payload.id)
    if (idx < 0) throw new Error('لم يتم العثور على العضو.')
    const before = members[idx]
    const updated: MemberRecord = {
      ...before,
      code: cleanCode,
      member_name: cleanName,
      phone: payload.phone.trim(),
      subscription_start_date: payload.subscription_start_date,
      subscription_end_date: payload.subscription_end_date,
      subscription_type: payload.subscription_type,
      is_active: payload.is_active,
    }
    members[idx] = updated
    await writeTab(SHEET_TABS.members, members.map(serializers.memberToRow))
    await writeAudit({
      member_id: updated.id,
      member_code: updated.code,
      admin_name: admin.display_name,
      admin_role: admin.role,
      action:
        before.is_active !== updated.is_active
          ? updated.is_active
            ? 'تفعيل اشتراك'
            : 'إيقاف اشتراك'
          : before.subscription_end_date !== updated.subscription_end_date
            ? 'تحديث الاشتراك'
            : 'تعديل بيانات',
      details: {
        summary: `تحديث بيانات العضو ${updated.member_name}`,
        before: {
          code: before.code,
          member_name: before.member_name,
          phone: before.phone,
          subscription_type: before.subscription_type,
          subscription_start_date: before.subscription_start_date,
          subscription_end_date: before.subscription_end_date,
          is_active: before.is_active,
        },
        after: {
          code: updated.code,
          member_name: updated.member_name,
          phone: updated.phone,
          subscription_type: updated.subscription_type,
          subscription_start_date: updated.subscription_start_date,
          subscription_end_date: updated.subscription_end_date,
          is_active: updated.is_active,
        },
      },
    })
    return updated
  }

  const created: MemberRecord = {
    id: newId('mem'),
    code: cleanCode,
    member_name: cleanName,
    phone: payload.phone.trim(),
    subscription_start_date: payload.subscription_start_date,
    subscription_end_date: payload.subscription_end_date,
    subscription_type: payload.subscription_type,
    is_active: payload.is_active,
    created_at: new Date().toISOString(),
  }
  await appendRow(SHEET_TABS.members, serializers.memberToRow(created))
  await writeAudit({
    member_id: created.id,
    member_code: created.code,
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: 'إضافة عضو',
    details: {
      summary: `إضافة عضو جديد: ${created.member_name} (${created.subscription_type})`,
      before: null,
      after: {
        code: created.code,
        member_name: created.member_name,
        subscription_type: created.subscription_type,
        subscription_end_date: created.subscription_end_date,
        is_active: created.is_active,
      },
    },
  })
  return created
}

export async function renewMemberSubscription(
  token: string,
  memberId: string,
  type: SubscriptionType,
): Promise<MemberRecord> {
  const admin = await requireAdminSession(token, ['owner', 'full'])
  const members = await getAllMembers()
  const idx = members.findIndex((m) => m.id === memberId)
  if (idx < 0) throw new Error('العضو غير موجود.')
  const before = members[idx]
  const today = getCairoDateString()
  const baseDate =
    isValidYMD(before.subscription_end_date) && before.subscription_end_date > today
      ? before.subscription_end_date
      : today
  const newEnd = addDaysYMD(baseDate, subscriptionDurationDays(type))
  const updated: MemberRecord = {
    ...before,
    subscription_start_date: before.subscription_end_date > today ? before.subscription_start_date : today,
    subscription_end_date: newEnd,
    subscription_type: type,
    is_active: true,
  }
  members[idx] = updated
  await writeTab(SHEET_TABS.members, members.map(serializers.memberToRow))
  await writeAudit({
    member_id: updated.id,
    member_code: updated.code,
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: 'تجديد اشتراك',
    details: {
      summary: `تجديد اشتراك ${updated.member_name} (${type})`,
      before: { subscription_end_date: before.subscription_end_date, subscription_type: before.subscription_type },
      after: { subscription_end_date: updated.subscription_end_date, subscription_type: updated.subscription_type },
    },
  })
  return updated
}

export async function toggleMemberActive(token: string, memberId: string): Promise<MemberRecord> {
  const admin = await requireAdminSession(token, ['owner', 'full'])
  const members = await getAllMembers()
  const idx = members.findIndex((m) => m.id === memberId)
  if (idx < 0) throw new Error('العضو غير موجود.')
  const before = members[idx]
  const updated = { ...before, is_active: !before.is_active }
  members[idx] = updated
  await writeTab(SHEET_TABS.members, members.map(serializers.memberToRow))
  await writeAudit({
    member_id: updated.id,
    member_code: updated.code,
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: updated.is_active ? 'تفعيل اشتراك' : 'إيقاف اشتراك',
    details: {
      summary: `${updated.is_active ? 'تفعيل' : 'إيقاف'} اشتراك ${updated.member_name}`,
      before: { is_active: before.is_active },
      after: { is_active: updated.is_active },
    },
  })
  return updated
}

export async function deleteMember(token: string, memberId: string): Promise<{ success: true }> {
  const admin = await requireAdminSession(token, ['owner', 'full'])
  const members = await getAllMembers()
  const target = members.find((m) => m.id === memberId)
  if (!target) throw new Error('العضو غير موجود.')
  const remaining = members.filter((m) => m.id !== memberId)
  await writeTab(SHEET_TABS.members, remaining.map(serializers.memberToRow))
  await writeAudit({
    member_id: target.id,
    member_code: target.code,
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: 'حذف عضو',
    details: {
      summary: `حذف العضو ${target.member_name}`,
      before: { code: target.code, member_name: target.member_name, phone: target.phone },
      after: null,
    },
  })
  return { success: true }
}

// =========================================================================
// Alerts, Data Quality & Backups
// =========================================================================

export async function getAlertsAndBackups(
  token: string,
  triggerAutoDailyBackup = true,
): Promise<{
  issues: DataQualityIssue[]
  expiring_7: ExpiringMember[]
  expiring_14: ExpiringMember[]
  expiring_30: ExpiringMember[]
  backups: BackupEntry[]
  auto_backup_created: boolean
}> {
  const admin = await requireAdminSession(token)
  const members = await getAllMembers()
  const today = getCairoDateString()
  const issues: DataQualityIssue[] = []
  const codeCount = new Map<string, number>()

  for (const m of members) {
    const norm = m.code.trim().toUpperCase()
    if (norm) codeCount.set(norm, (codeCount.get(norm) ?? 0) + 1)
  }

  for (const m of members) {
    const rawCode = m.code ?? ''
    if (!rawCode.trim()) {
      issues.push({
        severity: 'error',
        member_id: m.id,
        member_code: '-',
        member_name: m.member_name || 'بدون اسم',
        issue_type: 'كود فارغ',
        message: 'يوجد صف بدون كود اشتراك ولن يتمكن العضو من الدخول.',
      })
    } else {
      if (/\s/.test(rawCode)) {
        issues.push({
          severity: 'warning',
          member_id: m.id,
          member_code: rawCode,
          member_name: m.member_name,
          issue_type: 'مسافات في الكود',
          message: `الكود "${rawCode}" يحتوي على مسافات قد تسبب أخطاء عند تسجيل الدخول.`,
        })
      }
      if (rawCode.trim().length > 20) {
        issues.push({
          severity: 'warning',
          member_id: m.id,
          member_code: rawCode,
          member_name: m.member_name,
          issue_type: 'كود طويل',
          message: `الكود يتجاوز 20 حرفًا (${rawCode.trim().length} حرف).`,
        })
      }
      if ((codeCount.get(rawCode.trim().toUpperCase()) ?? 0) > 1) {
        issues.push({
          severity: 'error',
          member_id: m.id,
          member_code: rawCode,
          member_name: m.member_name,
          issue_type: 'كود مكرر',
          message: `الكود "${rawCode}" مكرر في أكثر من صف بصفحة members.`,
        })
      }
    }

    if (!m.member_name.trim()) {
      issues.push({
        severity: 'warning',
        member_id: m.id,
        member_code: rawCode,
        member_name: 'بدون اسم',
        issue_type: 'اسم فارغ',
        message: 'الاسم الكامل للعضو غير مسجل.',
      })
    }

    const startOk = isValidYMD(m.subscription_start_date)
    const endOk = isValidYMD(m.subscription_end_date)
    if (!startOk || !endOk) {
      issues.push({
        severity: 'error',
        member_id: m.id,
        member_code: rawCode,
        member_name: m.member_name,
        issue_type: 'تاريخ غير صالح',
        message: `صيغة تاريخ البداية (${m.subscription_start_date}) أو النهاية (${m.subscription_end_date}) غير صحيحة.`,
      })
    } else if (m.subscription_start_date > m.subscription_end_date) {
      issues.push({
        severity: 'error',
        member_id: m.id,
        member_code: rawCode,
        member_name: m.member_name,
        issue_type: 'بداية بعد نهاية',
        message: `تاريخ البداية (${m.subscription_start_date}) بعد تاريخ النهاية (${m.subscription_end_date}).`,
      })
    }
  }

  const activeWithDays: ExpiringMember[] = members
    .filter(
      (m) =>
        m.is_active &&
        isValidYMD(m.subscription_start_date) &&
        isValidYMD(m.subscription_end_date) &&
        m.subscription_start_date <= m.subscription_end_date,
    )
    .map((m) => ({ ...m, days_remaining: diffCairoDays(m.subscription_end_date, today) }))
    .filter((m) => m.days_remaining >= 0)
    .sort((a, b) => a.days_remaining - b.days_remaining)

  const expiring_7 = activeWithDays.filter((m) => m.days_remaining <= 7)
  const expiring_14 = activeWithDays.filter((m) => m.days_remaining <= 14)
  const expiring_30 = activeWithDays.filter((m) => m.days_remaining <= 30)

  let backups = await listBackupsMeta()
  let auto_backup_created = false
  if (triggerAutoDailyBackup && admin.role !== 'readonly') {
    const hasTodayAuto = backups.some((b) => getCairoDateString(b.created_at) === today)
    if (!hasTodayAuto) {
      await createBackupInternal('نسخة يومية تلقائية', true)
      backups = await listBackupsMeta()
      auto_backup_created = true
    }
  }

  return { issues, expiring_7, expiring_14, expiring_30, backups, auto_backup_created }
}

async function createBackupInternal(label: string, auto: boolean): Promise<BackupEntry> {
  const memberRows = await readTab(SHEET_TABS.members)
  const mealRows = await readTab(SHEET_TABS.meal_logs)
  const stamp = getBackupStamp()
  const members_tab = `bk_${stamp}_members`
  const meal_logs_tab = `bk_${stamp}_meal_logs`

  await writeTab(members_tab, memberRows)
  await writeTab(meal_logs_tab, mealRows)

  const entry: BackupEntry = {
    stamp,
    created_at: new Date().toISOString(),
    label,
    members_tab,
    meal_logs_tab,
    members_count: memberRows.length,
    meal_logs_count: mealRows.length,
    auto,
  }

  const current = await listBackupsMeta()
  const updated = [entry, ...current]
  const toDelete = updated.slice(MAX_BACKUPS)
  const kept = updated.slice(0, MAX_BACKUPS)

  for (const old of toDelete) {
    await deleteTab(old.members_tab).catch(() => undefined)
    await deleteTab(old.meal_logs_tab).catch(() => undefined)
  }
  await saveBackupsMeta(kept)
  return entry
}

export async function createManualBackup(token: string, label?: string): Promise<BackupEntry> {
  const admin = await requireAdminSession(token, ['owner', 'full'])
  const entry = await createBackupInternal(label?.trim() || 'نسخة احتياطية يدوية', false)
  await writeAudit({
    member_id: '',
    member_code: '-',
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: 'إنشاء نسخة احتياطية',
    details: {
      summary: `تم إنشاء نسخة احتياطية (${entry.stamp})`,
      before: null,
      after: { members_count: entry.members_count, meal_logs_count: entry.meal_logs_count },
    },
  })
  return entry
}

export async function restoreBackup(
  token: string,
  stamp: string,
): Promise<{ safety_backup: BackupEntry; restored: BackupEntry }> {
  const admin = await requireAdminSession(token, ['owner', 'full'])
  const backups = await listBackupsMeta()
  const target = backups.find((b) => b.stamp === stamp)
  if (!target) throw new Error('النسخة الاحتياطية المطلوبة غير موجودة.')

  // Create safety backup before overwriting current tabs
  const safety_backup = await createBackupInternal(`نسخة أمان قبل الاستعادة (${stamp})`, false)
  const membersBackup = await readTab(target.members_tab)
  const mealsBackup = await readTab(target.meal_logs_tab)

  await writeTab(SHEET_TABS.members, membersBackup)
  await writeTab(SHEET_TABS.meal_logs, mealsBackup)

  await writeAudit({
    member_id: '',
    member_code: '-',
    admin_name: admin.display_name,
    admin_role: admin.role,
    action: 'استعادة نسخة احتياطية',
    details: {
      summary: `تمت استعادة النسخة ${stamp} بعد حفظ نسخة أمان (${safety_backup.stamp})`,
      before: { safety_stamp: safety_backup.stamp },
      after: { restored_stamp: stamp, members_count: membersBackup.length, meal_logs_count: mealsBackup.length },
    },
  })

  return { safety_backup, restored: target }
}

// =========================================================================
// Audit Logs
// =========================================================================

export async function listAuditLogs(token: string, limit = 300): Promise<AuditLogRecord[]> {
  await requireAdminSession(token)
  const rows = await readTab(SHEET_TABS.audit)
  return rows
    .map(rowToAudit)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
}

// =========================================================================
// Admins Management (Owner / Full only)
// =========================================================================

export async function listAdmins(token: string): Promise<SafeAdmin[]> {
  await requireAdminSession(token, ['owner', 'full'])
  const admins = await getAllAdmins()
  return admins.map(toSafeAdmin).sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export async function upsertAdmin(
  token: string,
  payload: {
    id?: string
    username: string
    display_name: string
    role: AdminRole
    is_active: boolean
    passcode?: string
  },
): Promise<SafeAdmin> {
  const actor = await requireAdminSession(token, ['owner', 'full'])
  const admins = await getAllAdmins()
  const cleanUser = payload.username.trim().toLowerCase()
  if (!cleanUser || !payload.display_name.trim()) {
    throw new Error('اسم المستخدم والاسم الظاهر مطلوبان.')
  }
  const dup = admins.find((a) => a.username.toLowerCase() === cleanUser && a.id !== payload.id)
  if (dup) throw new Error('اسم المستخدم مسجل لمشرف آخر.')

  if (payload.role === 'owner' && actor.role !== 'owner') {
    throw new Error('المالك فقط يمكنه إنشاء أو تعديل حساب مالك.')
  }

  if (payload.id) {
    const idx = admins.findIndex((a) => a.id === payload.id)
    if (idx < 0) throw new Error('المشرف غير موجود.')
    const before = admins[idx]
    if (before.role === 'owner' && actor.role !== 'owner') {
      throw new Error('لا يمكن تعديل حساب المالك إلا من خلال المالك نفسه.')
    }
    let passcode_hash = before.passcode_hash
    if (payload.passcode && payload.passcode.trim()) {
      if (payload.passcode.trim().length < 6) {
        throw new Error('كود الدخول يجب أن لا يقل عن 6 أحرف.')
      }
      passcode_hash = await bcrypt.hash(payload.passcode.trim(), 10)
    }
    const updated: AdminRecord = {
      ...before,
      username: cleanUser,
      display_name: payload.display_name.trim(),
      role: payload.role,
      is_active: payload.is_active,
      passcode_hash,
    }
    admins[idx] = updated
    await writeTab(SHEET_TABS.admins, admins.map(serializers.adminToRow))
    await writeAudit({
      member_id: '',
      member_code: '-',
      admin_name: actor.display_name,
      admin_role: actor.role,
      action: 'تعديل مشرف',
      details: {
        summary: `تعديل بيانات المشرف ${updated.display_name}`,
        before: { username: before.username, role: before.role, is_active: before.is_active },
        after: { username: updated.username, role: updated.role, is_active: updated.is_active },
      },
    })
    return toSafeAdmin(updated)
  }

  if (!payload.passcode || payload.passcode.trim().length < 6) {
    throw new Error('يجب تعيين كود دخول للمشرف الجديد (6 أحرف على الأقل).')
  }
  const created: AdminRecord = {
    id: newId('adm'),
    username: cleanUser,
    display_name: payload.display_name.trim(),
    role: payload.role,
    passcode_hash: await bcrypt.hash(payload.passcode.trim(), 10),
    is_active: payload.is_active,
    created_at: new Date().toISOString(),
  }
  await appendRow(SHEET_TABS.admins, serializers.adminToRow(created))
  await writeAudit({
    member_id: '',
    member_code: '-',
    admin_name: actor.display_name,
    admin_role: actor.role,
    action: 'إضافة مشرف',
    details: {
      summary: `إضافة المشرف ${created.display_name} بصلاحية ${created.role}`,
      before: null,
      after: { username: created.username, role: created.role, is_active: created.is_active },
    },
  })
  return toSafeAdmin(created)
}

export async function deleteAdmin(token: string, adminId: string): Promise<{ success: true }> {
  const actor = await requireAdminSession(token, ['owner', 'full'])
  if (actor.id === adminId) throw new Error('لا يمكنك حذف حسابك الحالي.')
  const admins = await getAllAdmins()
  const target = admins.find((a) => a.id === adminId)
  if (!target) throw new Error('المشرف غير موجود.')
  if (target.role === 'owner') throw new Error('لا يمكن حذف حساب المالك.')
  const remaining = admins.filter((a) => a.id !== adminId)
  await writeTab(SHEET_TABS.admins, remaining.map(serializers.adminToRow))
  await writeAudit({
    member_id: '',
    member_code: '-',
    admin_name: actor.display_name,
    admin_role: actor.role,
    action: 'حذف مشرف',
    details: {
      summary: `حذف المشرف ${target.display_name}`,
      before: { username: target.username, role: target.role },
      after: null,
    },
  })
  return { success: true }
}

// =========================================================================
// Diagnostics & Workout Prep
// =========================================================================

export async function getLastMealLogStats(): Promise<{
  last_request: { created_at: string; member_code: string; food_name: string; status: MealStatus } | null
  last_error: { created_at: string; member_code: string; error_detail: string } | null
}> {
  const meals = (await getAllMeals()).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const last = meals[0]
  const lastErr = meals.find((m) => m.status === 'error')
  return {
    last_request: last
      ? {
          created_at: last.created_at,
          member_code: last.member_code,
          food_name: last.food_name,
          status: last.status,
        }
      : null,
    last_error: lastErr
      ? {
          created_at: lastErr.created_at,
          member_code: lastErr.member_code,
          error_detail: lastErr.error_detail,
        }
      : null,
  }
}

export async function provisionWorkoutTabs(token: string) {
  await requireAdminSession(token, ['owner', 'full'])
  return ensureWorkoutTabs()
}
