import fs from 'node:fs/promises'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { addDaysYMD, getBackupStamp, getCairoDateString } from './cairo-time'
import type {
  AdminRecord,
  AuditLogRecord,
  BackupEntry,
  MealAnalysisResult,
  MealLogRecord,
  MemberRecord,
  SettingRecord,
  StorageMeta,
  WeightLogRecord,
} from './types'

export const SPREADSHEET_ID =
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID || '11wD66leFFJXxKGpgoeVp2y3VUdrOu0aZm4OgVxlLowc'

export const SHEET_TABS = {
  members: 'members',
  admins: 'admins',
  settings: 'settings',
  meal_logs: 'meal_logs',
  audit: 'audit',
  weight_logs: 'weight_logs',
} as const

/**
 * Tabs defined in code for the upcoming Workout Tracking module.
 * Not yet wired to UI; ensureWorkoutTabs() provisions headers when ready.
 */
export const WORKOUT_TABS = {
  workout_plans: ['id', 'member_code', 'name', 'days_json', 'is_active', 'created_at'],
  workout_sessions: ['id', 'member_code', 'plan_id', 'session_date', 'started_at', 'ended_at', 'notes'],
  workout_exercises: ['id', 'session_id', 'exercise_name', 'muscle_group', 'order_index'],
  workout_sets: ['id', 'exercise_id', 'set_number', 'weight_kg', 'reps', 'is_pr', 'created_at'],
  workout_custom_exercises: ['id', 'member_code', 'name', 'muscle_group', 'created_at'],
} as const

export const TAB_HEADERS: Record<string, readonly string[]> = {
  members: [
    'id',
    'code',
    'member_name',
    'phone',
    'subscription_start_date',
    'subscription_end_date',
    'subscription_type',
    'is_active',
    'created_at',
  ],
  admins: ['id', 'username', 'display_name', 'role', 'passcode_hash', 'is_active', 'created_at'],
  settings: ['key', 'value'],
  meal_logs: [
    'id',
    'member_code',
    'member_name',
    'food_name',
    'calories',
    'protein_g',
    'carbs_g',
    'fat_g',
    'weight_kg',
    'weight_g',
    'goal',
    'status',
    'error_detail',
    'result',
    'created_at',
  ],
  audit: ['id', 'member_id', 'member_code', 'admin_name', 'admin_role', 'action', 'details', 'created_at'],
  weight_logs: ['id', 'member_code', 'weight_kg', 'created_at'],
  ...WORKOUT_TABS,
}

export interface SheetDatabaseState {
  tabs: Record<string, Array<Record<string, string>>>
  backups: BackupEntry[]
}

const isServerlessReadOnly = Boolean(
  process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME,
)
const DATA_DIR = isServerlessReadOnly
  ? path.resolve('/tmp', 'starkgym-data')
  : path.resolve(process.cwd(), '.data')
const DATA_FILE = path.join(DATA_DIR, 'starkgym-store.json')

const hasGatewayConfig = () => Boolean(process.env.GOOGLE_SHEETS_GATEWAY_URL)

export function getStorageMeta(): StorageMeta {
  return {
    backend: hasGatewayConfig() ? 'google_sheets' : 'local_json_fallback',
    spreadsheet_id: SPREADSHEET_ID,
    workout_tabs_defined: Object.keys(WORKOUT_TABS),
  }
}

function isoAtCairoOffset(daysAgo: number, hour: number, minute: number): string {
  const dateYmd = addDaysYMD(getCairoDateString(), -daysAgo)
  const hh = String(hour).padStart(2, '0')
  const mm = String(minute).padStart(2, '0')
  // Africa/Cairo is UTC+2 in winter (Dec)
  return new Date(`${dateYmd}T${hh}:${mm}:00+02:00`).toISOString()
}

function buildSeedMealResult(params: {
  meal_name: string
  estimated_weight_g: number
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  ingredients: MealAnalysisResult['ingredients']
  confidence: number
  daily_calorie_need: number
  daily_protein_goal: number
  analysis_note: string
  image_preview?: string
}): MealAnalysisResult {
  const spread = Math.round(params.calories * 0.08)
  return {
    meal_name: params.meal_name,
    estimated_weight_g: params.estimated_weight_g,
    calories: params.calories,
    calories_min: Math.max(0, params.calories - spread),
    calories_max: params.calories + spread,
    protein_g: params.protein_g,
    carbs_g: params.carbs_g,
    fat_g: params.fat_g,
    ingredients: params.ingredients,
    confidence: params.confidence,
    daily_calorie_need: params.daily_calorie_need,
    daily_protein_goal: params.daily_protein_goal,
    meal_percentage_of_day: Math.round((params.calories / params.daily_calorie_need) * 100),
    analysis_note: params.analysis_note,
    source: 'n8n',
    image_preview: params.image_preview,
  }
}

function memberToRow(m: MemberRecord): Record<string, string> {
  return {
    id: m.id,
    code: m.code,
    member_name: m.member_name,
    phone: m.phone,
    subscription_start_date: m.subscription_start_date,
    subscription_end_date: m.subscription_end_date,
    subscription_type: m.subscription_type,
    is_active: m.is_active ? 'true' : 'false',
    created_at: m.created_at,
  }
}

function adminToRow(a: AdminRecord): Record<string, string> {
  return {
    id: a.id,
    username: a.username,
    display_name: a.display_name,
    role: a.role,
    passcode_hash: a.passcode_hash,
    is_active: a.is_active ? 'true' : 'false',
    created_at: a.created_at,
  }
}

function mealToRow(m: MealLogRecord): Record<string, string> {
  return {
    id: m.id,
    member_code: m.member_code,
    member_name: m.member_name,
    food_name: m.food_name,
    calories: String(m.calories),
    protein_g: String(m.protein_g),
    carbs_g: String(m.carbs_g),
    fat_g: String(m.fat_g),
    weight_kg: String(m.weight_kg),
    weight_g: m.weight_g === null ? '' : String(m.weight_g),
    goal: m.goal,
    status: m.status,
    error_detail: m.error_detail,
    result: m.result ? JSON.stringify(m.result) : '',
    created_at: m.created_at,
  }
}

function auditToRow(a: AuditLogRecord): Record<string, string> {
  return {
    id: a.id,
    member_id: a.member_id,
    member_code: a.member_code,
    admin_name: a.admin_name,
    admin_role: a.admin_role,
    action: a.action,
    details: JSON.stringify(a.details),
    created_at: a.created_at,
  }
}

function weightToRow(w: WeightLogRecord): Record<string, string> {
  return {
    id: w.id,
    member_code: w.member_code,
    weight_kg: String(w.weight_kg),
    created_at: w.created_at,
  }
}

async function createSeedState(): Promise<SheetDatabaseState> {
  const today = getCairoDateString()
  const ownerHash = await bcrypt.hash('owner123', 10)
  const coachHash = await bcrypt.hash('coach123', 10)
  const viewerHash = await bcrypt.hash('view123', 10)

  const members: MemberRecord[] = [
    {
      id: 'mem-101',
      code: 'STARK101',
      member_name: 'أحمد محمد علي',
      phone: '01012345678',
      subscription_start_date: addDaysYMD(today, -12),
      subscription_end_date: addDaysYMD(today, 18),
      subscription_type: 'شهر',
      is_active: true,
      created_at: isoAtCairoOffset(45, 11, 15),
    },
    {
      id: 'mem-102',
      code: 'STARK102',
      member_name: 'سارة حسن محمود',
      phone: '01123456789',
      subscription_start_date: addDaysYMD(today, -25),
      subscription_end_date: addDaysYMD(today, 5),
      subscription_type: 'شهر',
      is_active: true,
      created_at: isoAtCairoOffset(25, 14, 20),
    },
    {
      id: 'mem-103',
      code: 'STARK103',
      member_name: 'عمر خالد السيد',
      phone: '01234567890',
      subscription_start_date: addDaysYMD(today, -78),
      subscription_end_date: addDaysYMD(today, 12),
      subscription_type: '3 شهور',
      is_active: true,
      created_at: isoAtCairoOffset(78, 17, 45),
    },
    {
      id: 'mem-104',
      code: 'STARK104',
      member_name: 'يوسف طارق إبراهيم',
      phone: '01098765432',
      subscription_start_date: addDaysYMD(today, -6),
      subscription_end_date: addDaysYMD(today, 24),
      subscription_type: 'شهر',
      is_active: true,
      created_at: isoAtCairoOffset(6, 10, 0),
    },
    {
      id: 'mem-105',
      code: 'STARK105',
      member_name: 'ندى عادل فتحي',
      phone: '01555112233',
      subscription_start_date: addDaysYMD(today, -30),
      subscription_end_date: addDaysYMD(today, 60),
      subscription_type: '3 شهور',
      is_active: true,
      created_at: isoAtCairoOffset(30, 19, 10),
    },
    {
      id: 'mem-106',
      code: 'STARK106',
      member_name: 'كريم أشرف عبد الله',
      phone: '01044332211',
      subscription_start_date: addDaysYMD(today, -90),
      subscription_end_date: addDaysYMD(today, 275),
      subscription_type: 'سنة',
      is_active: true,
      created_at: isoAtCairoOffset(90, 16, 30),
    },
    {
      id: 'mem-107',
      code: 'STARK107',
      member_name: 'محمود سمير نبيل',
      phone: '01222446688',
      subscription_start_date: addDaysYMD(today, -40),
      subscription_end_date: addDaysYMD(today, -10),
      subscription_type: 'شهر',
      is_active: false,
      created_at: isoAtCairoOffset(40, 13, 0),
    },
    // Intentional data-quality warnings so AlertsPanel demonstrates live checks
    {
      id: 'mem-108',
      code: 'STARK108',
      member_name: 'حسام رجب محمد',
      phone: '01188776655',
      subscription_start_date: addDaysYMD(today, 10),
      subscription_end_date: addDaysYMD(today, 3),
      subscription_type: 'شهر',
      is_active: true,
      created_at: isoAtCairoOffset(3, 18, 0),
    },
    {
      id: 'mem-109',
      code: 'STARK 109',
      member_name: 'منى مصطفى سعيد',
      phone: '01033445566',
      subscription_start_date: addDaysYMD(today, -2),
      subscription_end_date: addDaysYMD(today, 28),
      subscription_type: 'شهر',
      is_active: true,
      created_at: isoAtCairoOffset(2, 12, 15),
    },
  ]

  const admins: AdminRecord[] = [
    {
      id: 'adm-owner',
      username: 'owner',
      display_name: 'كابتن طارق (المالك)',
      role: 'owner',
      passcode_hash: ownerHash,
      is_active: true,
      created_at: isoAtCairoOffset(120, 9, 0),
    },
    {
      id: 'adm-coach',
      username: 'coach',
      display_name: 'كابتن زياد',
      role: 'full',
      passcode_hash: coachHash,
      is_active: true,
      created_at: isoAtCairoOffset(60, 12, 0),
    },
    {
      id: 'adm-viewer',
      username: 'viewer',
      display_name: 'سلمى (متابعة)',
      role: 'readonly',
      passcode_hash: viewerHash,
      is_active: true,
      created_at: isoAtCairoOffset(20, 15, 30),
    },
  ]

  const settings: SettingRecord[] = [{ key: 'owner_passcode_hash', value: ownerHash }]

  const meal_logs: MealLogRecord[] = [
    {
      id: 'ml-001',
      member_code: 'STARK101',
      member_name: 'أحمد محمد علي',
      food_name: 'صدر دجاج مشوي مع أرز بسمتي وسلطة',
      calories: 565,
      protein_g: 48,
      carbs_g: 58,
      fat_g: 14,
      weight_kg: 84.8,
      weight_g: 420,
      goal: 'تنشيف',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'صدر دجاج مشوي مع أرز بسمتي وسلطة خضراء',
        estimated_weight_g: 420,
        calories: 565,
        protein_g: 48,
        carbs_g: 58,
        fat_g: 14,
        confidence: 92,
        daily_calorie_need: 2250,
        daily_protein_goal: 178,
        image_preview: '/images/sample-meal.jpg',
        analysis_note:
          'وجبة ممتازة بعد التمرين للتنشيف: بروتين عالي ونظيف مع كارب متوسط الامتصاص. لو عايز تقلل الدهون أكتر، اكتفِ بنصف كمية الطحينة.',
        ingredients: [
          { name: 'صدر دجاج مشوي', weight_g: 170, calories: 280, protein_g: 42, carbs_g: 0, fat_g: 6 },
          { name: 'أرز بسمتي مطبوخ', weight_g: 150, calories: 195, protein_g: 4, carbs_g: 44, fat_g: 1 },
          { name: 'سلطة خيار وطماطم وبقدونس', weight_g: 80, calories: 30, protein_g: 1, carbs_g: 6, fat_g: 0 },
          { name: 'طحينة خفيفة', weight_g: 20, calories: 60, protein_g: 1, carbs_g: 8, fat_g: 7 },
        ],
      }),
      created_at: isoAtCairoOffset(0, 14, 15),
    },
    {
      id: 'ml-002',
      member_code: 'STARK101',
      member_name: 'أحمد محمد علي',
      food_name: 'شوفان باللبن مع موز وزبدة فول سوداني',
      calories: 430,
      protein_g: 19,
      carbs_g: 56,
      fat_g: 14,
      weight_kg: 84.8,
      weight_g: 340,
      goal: 'تنشيف',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'شوفان باللبن خالي الدسم مع موز',
        estimated_weight_g: 340,
        calories: 430,
        protein_g: 19,
        carbs_g: 56,
        fat_g: 14,
        confidence: 88,
        daily_calorie_need: 2250,
        daily_protein_goal: 178,
        analysis_note:
          'فطار متوازن يمنح طاقة ثابتة قبل التمرين. أضف سكوب واي بروتين أو 3 بياض بيض لرفع البروتين الصباحي.',
        ingredients: [
          { name: 'شوفان كامل', weight_g: 60, calories: 228, protein_g: 8, carbs_g: 40, fat_g: 4 },
          { name: 'لبن خالي الدسم', weight_g: 180, calories: 64, protein_g: 6, carbs_g: 9, fat_g: 0 },
          { name: 'موزة متوسطة', weight_g: 85, calories: 76, protein_g: 1, carbs_g: 19, fat_g: 0 },
          { name: 'زبدة فول سوداني', weight_g: 15, calories: 62, protein_g: 4, carbs_g: 3, fat_g: 10 },
        ],
      }),
      created_at: isoAtCairoOffset(0, 9, 10),
    },
    {
      id: 'ml-003',
      member_code: 'STARK101',
      member_name: 'أحمد محمد علي',
      food_name: 'سمك مشوي مع بطاطا حلوة وسلطة',
      calories: 520,
      protein_g: 44,
      carbs_g: 49,
      fat_g: 15,
      weight_kg: 85.1,
      weight_g: 400,
      goal: 'تنشيف',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'فيليه بلطي مشوي مع بطاطا حلوة',
        estimated_weight_g: 400,
        calories: 520,
        protein_g: 44,
        carbs_g: 49,
        fat_g: 15,
        confidence: 86,
        daily_calorie_need: 2250,
        daily_protein_goal: 178,
        analysis_note: 'اختيار ذكي للعشاء أو الغداء، خفيف على الهضم وغني بأحماض أوميجا.',
        ingredients: [
          { name: 'سمك فيليه مشوي', weight_g: 190, calories: 270, protein_g: 40, carbs_g: 0, fat_g: 11 },
          { name: 'بطاطا حلوة مشوية', weight_g: 150, calories: 190, protein_g: 3, carbs_g: 42, fat_g: 0 },
          { name: 'سلطة خضراء بزيت زيتون', weight_g: 60, calories: 60, protein_g: 1, carbs_g: 7, fat_g: 4 },
        ],
      }),
      created_at: isoAtCairoOffset(1, 15, 40),
    },
    {
      id: 'ml-004',
      member_code: 'STARK101',
      member_name: 'أحمد محمد علي',
      food_name: 'جبنة قريش مع 3 بيضات مسلوقة وعيش بلدي',
      calories: 465,
      protein_g: 39,
      carbs_g: 34,
      fat_g: 19,
      weight_kg: 85.1,
      weight_g: 310,
      goal: 'تنشيف',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'فطار مصري عالي البروتين',
        estimated_weight_g: 310,
        calories: 465,
        protein_g: 39,
        carbs_g: 34,
        fat_g: 19,
        confidence: 90,
        daily_calorie_need: 2250,
        daily_protein_goal: 178,
        analysis_note: 'وجبة مصرية اقتصادية ومثالية لبناء العضلات والحفاظ على الشبع لساعات طويلة.',
        ingredients: [
          { name: 'جبنة قريش', weight_g: 120, calories: 120, protein_g: 18, carbs_g: 4, fat_g: 3 },
          { name: 'بيض مسلوق (3 حبات)', weight_g: 130, calories: 205, protein_g: 17, carbs_g: 1, fat_g: 15 },
          { name: 'نصف رغيف بلدي', weight_g: 60, calories: 140, protein_g: 4, carbs_g: 29, fat_g: 1 },
        ],
      }),
      created_at: isoAtCairoOffset(1, 9, 45),
    },
    {
      id: 'ml-005',
      member_code: 'STARK102',
      member_name: 'سارة حسن محمود',
      food_name: 'سلطة تونة بالذرة والأفوكادو',
      calories: 380,
      protein_g: 31,
      carbs_g: 22,
      fat_g: 18,
      weight_kg: 63,
      weight_g: 290,
      goal: 'تنشيف',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'سلطة تونة بالأفوكادو',
        estimated_weight_g: 290,
        calories: 380,
        protein_g: 31,
        carbs_g: 22,
        fat_g: 18,
        confidence: 89,
        daily_calorie_need: 1650,
        daily_protein_goal: 125,
        analysis_note: 'دهون صحية ممتازة من الأفوكادو وبروتين سريع الامتصاص من التونة.',
        ingredients: [
          { name: 'تونة مصفاة بالماء', weight_g: 130, calories: 165, protein_g: 28, carbs_g: 0, fat_g: 2 },
          { name: 'أفوكادو', weight_g: 70, calories: 112, protein_g: 1, carbs_g: 6, fat_g: 10 },
          { name: 'ذرة حلوة وخضار ورقية', weight_g: 90, calories: 103, protein_g: 2, carbs_g: 16, fat_g: 6 },
        ],
      }),
      created_at: isoAtCairoOffset(0, 13, 20),
    },
    {
      id: 'ml-006',
      member_code: 'STARK103',
      member_name: 'عمر خالد السيد',
      food_name: 'كفتة مشوية مع مكرونة فرن وخضار سوتيه',
      calories: 790,
      protein_g: 52,
      carbs_g: 78,
      fat_g: 29,
      weight_kg: 79,
      weight_g: 490,
      goal: 'تضخيم',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'كفتة مشوية مع مكرونة',
        estimated_weight_g: 490,
        calories: 790,
        protein_g: 52,
        carbs_g: 78,
        fat_g: 29,
        confidence: 84,
        daily_calorie_need: 2950,
        daily_protein_goal: 155,
        analysis_note: 'ممتازة في مرحلة التضخيم لتوفير سعرات وبروتين مرتفع بعد تمرين الحديد.',
        ingredients: [
          { name: 'كفتة لحم مشوية', weight_g: 200, calories: 410, protein_g: 40, carbs_g: 4, fat_g: 26 },
          { name: 'مكرونة مسلوقة بصلصة طماطم', weight_g: 210, calories: 330, protein_g: 10, carbs_g: 64, fat_g: 2 },
          { name: 'خضار سوتيه', weight_g: 80, calories: 50, protein_g: 2, carbs_g: 10, fat_g: 1 },
        ],
      }),
      created_at: isoAtCairoOffset(2, 16, 10),
    },
    {
      id: 'ml-007',
      member_code: 'STARK105',
      member_name: 'ندى عادل فتحي',
      food_name: 'زبادي يوناني مع توت ومكسرات',
      calories: 295,
      protein_g: 22,
      carbs_g: 26,
      fat_g: 11,
      weight_kg: 59,
      weight_g: 220,
      goal: 'ثبات',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'زبادي يوناني بالتوت واللوز',
        estimated_weight_g: 220,
        calories: 295,
        protein_g: 22,
        carbs_g: 26,
        fat_g: 11,
        confidence: 94,
        daily_calorie_need: 1850,
        daily_protein_goal: 105,
        analysis_note: 'سناك رائع بين الوجبات يدعم هدف البروتين اليومي بدون سكريات مضافة.',
        ingredients: [
          { name: 'زبادي يوناني سادة', weight_g: 160, calories: 160, protein_g: 18, carbs_g: 7, fat_g: 6 },
          { name: 'توت مشكل', weight_g: 45, calories: 45, protein_g: 1, carbs_g: 16, fat_g: 0 },
          { name: 'لوز محمص', weight_g: 15, calories: 90, protein_g: 3, carbs_g: 3, fat_g: 5 },
        ],
      }),
      created_at: isoAtCairoOffset(3, 18, 5),
    },
    {
      id: 'ml-008',
      member_code: 'STARK104',
      member_name: 'يوسف طارق إبراهيم',
      food_name: 'محاولة غير مكتملة (صورة الوجبة)',
      calories: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      weight_kg: 82,
      weight_g: null,
      goal: 'تضخيم',
      status: 'error',
      error_detail: 'تعذر الاتصال بخدمة التحليل n8n (Timeout 90s) — يرجى التحقق من حالة الـ webhook وإعادة المحاولة.',
      result: null,
      created_at: isoAtCairoOffset(1, 20, 45),
    },
    {
      id: 'ml-009',
      member_code: 'STARK101',
      member_name: 'أحمد محمد علي',
      food_name: 'ستيك لحم مشوي مع بطاطس مشوية',
      calories: 610,
      protein_g: 46,
      carbs_g: 42,
      fat_g: 27,
      weight_kg: 85.7,
      weight_g: 370,
      goal: 'تنشيف',
      status: 'success',
      error_detail: '',
      result: buildSeedMealResult({
        meal_name: 'ستيك لحم مشوي مع بطاطس مشوية',
        estimated_weight_g: 370,
        calories: 610,
        protein_g: 46,
        carbs_g: 42,
        fat_g: 27,
        confidence: 87,
        daily_calorie_need: 2250,
        daily_protein_goal: 178,
        analysis_note: 'غنية بالكرياتين الطبيعي والحديد، راقب دهون القطعية عند التنشيف.',
        ingredients: [
          { name: 'ستيك بقري قليل الدهن', weight_g: 180, calories: 390, protein_g: 42, carbs_g: 0, fat_g: 24 },
          { name: 'بطاطس مشوية بالأعشاب', weight_g: 190, calories: 220, protein_g: 4, carbs_g: 42, fat_g: 3 },
        ],
      }),
      created_at: isoAtCairoOffset(4, 15, 10),
    },
  ]

  const weight_logs: WeightLogRecord[] = [
    { id: 'wl-1', member_code: 'STARK101', weight_kg: 88.4, created_at: isoAtCairoOffset(42, 8, 30) },
    { id: 'wl-2', member_code: 'STARK101', weight_kg: 87.9, created_at: isoAtCairoOffset(35, 8, 35) },
    { id: 'wl-3', member_code: 'STARK101', weight_kg: 87.2, created_at: isoAtCairoOffset(28, 8, 20) },
    { id: 'wl-4', member_code: 'STARK101', weight_kg: 86.6, created_at: isoAtCairoOffset(21, 8, 15) },
    { id: 'wl-5', member_code: 'STARK101', weight_kg: 86.1, created_at: isoAtCairoOffset(14, 8, 45) },
    { id: 'wl-6', member_code: 'STARK101', weight_kg: 85.7, created_at: isoAtCairoOffset(7, 8, 30) },
    { id: 'wl-7', member_code: 'STARK101', weight_kg: 85.1, created_at: isoAtCairoOffset(2, 8, 15) },
    { id: 'wl-8', member_code: 'STARK101', weight_kg: 84.8, created_at: isoAtCairoOffset(0, 8, 10) },
    { id: 'wl-9', member_code: 'STARK102', weight_kg: 64.5, created_at: isoAtCairoOffset(14, 9, 0) },
    { id: 'wl-10', member_code: 'STARK102', weight_kg: 63.0, created_at: isoAtCairoOffset(0, 9, 0) },
  ]

  const audit: AuditLogRecord[] = [
    {
      id: 'aud-1',
      member_id: 'mem-101',
      member_code: 'STARK101',
      admin_name: 'كابتن طارق (المالك)',
      admin_role: 'owner',
      action: 'تحديث الاشتراك',
      details: {
        summary: 'تجديد اشتراك أحمد محمد علي لمدة شهر',
        before: { subscription_end_date: addDaysYMD(today, -12), is_active: true },
        after: { subscription_end_date: addDaysYMD(today, 18), is_active: true },
      },
      created_at: isoAtCairoOffset(12, 11, 20),
    },
    {
      id: 'aud-2',
      member_id: 'mem-104',
      member_code: 'STARK104',
      admin_name: 'كابتن زياد',
      admin_role: 'full',
      action: 'إضافة عضو',
      details: {
        summary: 'تسجيل عضو جديد: يوسف طارق إبراهيم',
        before: null,
        after: { code: 'STARK104', subscription_type: 'شهر', is_active: true },
      },
      created_at: isoAtCairoOffset(6, 10, 5),
    },
    {
      id: 'aud-3',
      member_id: 'mem-107',
      member_code: 'STARK107',
      admin_name: 'كابتن طارق (المالك)',
      admin_role: 'owner',
      action: 'إيقاف اشتراك',
      details: {
        summary: 'إيقاف اشتراك محمود سمير نبيل لانتهاء المدة',
        before: { is_active: true },
        after: { is_active: false },
      },
      created_at: isoAtCairoOffset(5, 16, 40),
    },
    {
      id: 'aud-4',
      member_id: 'mem-105',
      member_code: 'STARK105',
      admin_name: 'كابتن زياد',
      admin_role: 'full',
      action: 'تعديل بيانات',
      details: {
        summary: 'تحديث رقم موبايل ندى عادل فتحي',
        before: { phone: '01555112200' },
        after: { phone: '01555112233' },
      },
      created_at: isoAtCairoOffset(2, 14, 10),
    },
  ]

  const memberRows = members.map(memberToRow)
  const mealRows = meal_logs.map(mealToRow)
  const initialStamp = getBackupStamp()
  const membersTab = `bk_${initialStamp}_members`
  const mealsTab = `bk_${initialStamp}_meal_logs`

  const state: SheetDatabaseState = {
    tabs: {
      members: memberRows,
      admins: admins.map(adminToRow),
      settings: settings.map((s) => ({ key: s.key, value: s.value })),
      meal_logs: mealRows,
      audit: audit.map(auditToRow),
      weight_logs: weight_logs.map(weightToRow),
      [membersTab]: memberRows.map((r) => ({ ...r })),
      [mealsTab]: mealRows.map((r) => ({ ...r })),
    },
    backups: [
      {
        stamp: initialStamp,
        created_at: new Date().toISOString(),
        label: 'نسخة يومية تلقائية أولية',
        members_tab: membersTab,
        meal_logs_tab: mealsTab,
        members_count: memberRows.length,
        meal_logs_count: mealRows.length,
        auto: true,
      },
    ],
  }

  return state
}

let memoryCache: SheetDatabaseState | null = null
let writeChain: Promise<void> = Promise.resolve()

async function readLocalState(): Promise<SheetDatabaseState> {
  if (memoryCache) return memoryCache
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8')
    const parsed = JSON.parse(raw) as SheetDatabaseState
    if (parsed && parsed.tabs && typeof parsed.tabs === 'object') {
      // Ensure required tabs exist
      for (const tabName of Object.values(SHEET_TABS)) {
        if (!Array.isArray(parsed.tabs[tabName])) parsed.tabs[tabName] = []
      }
      if (!Array.isArray(parsed.backups)) parsed.backups = []
      memoryCache = parsed
      return memoryCache
    }
  } catch {
    // Seed fresh state on first run
  }
  const seeded = await createSeedState()
  await persistLocalState(seeded)
  memoryCache = seeded
  return seeded
}

async function persistLocalState(state: SheetDatabaseState): Promise<void> {
  memoryCache = state
  writeChain = writeChain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(DATA_FILE, JSON.stringify(state, null, 2), 'utf8')
  })
  await writeChain
}

async function gatewayRequest<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const url = process.env.GOOGLE_SHEETS_GATEWAY_URL
  if (!url) {
    throw new Error('GOOGLE_SHEETS_GATEWAY_URL is not configured')
  }
  const token = process.env.GOOGLE_SHEETS_GATEWAY_TOKEN
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      spreadsheetId: SPREADSHEET_ID,
      action,
      ...(token ? { token } : {}),
      ...payload,
    }),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Google Sheets Gateway error (${res.status}): ${text || res.statusText}`)
  }
  return (await res.json()) as T
}

export async function readTab(tabName: string): Promise<Array<Record<string, string>>> {
  if (hasGatewayConfig()) {
    const res = await gatewayRequest<{ rows: Array<Record<string, string>> }>('readTab', { tabName })
    return res.rows ?? []
  }
  const state = await readLocalState()
  if (!state.tabs[tabName]) {
    state.tabs[tabName] = []
    await persistLocalState(state)
  }
  return state.tabs[tabName].map((r) => ({ ...r }))
}

export async function writeTab(tabName: string, rows: Array<Record<string, string>>): Promise<void> {
  const headers = TAB_HEADERS[tabName]
  if (hasGatewayConfig()) {
    await gatewayRequest('writeTab', { tabName, headers, rows })
    return
  }
  const state = await readLocalState()
  state.tabs[tabName] = rows.map((r) => ({ ...r }))
  await persistLocalState(state)
}

export async function appendRow(tabName: string, row: Record<string, string>): Promise<void> {
  const headers = TAB_HEADERS[tabName]
  if (hasGatewayConfig()) {
    await gatewayRequest('appendRow', { tabName, headers, row })
    return
  }
  const state = await readLocalState()
  if (!state.tabs[tabName]) state.tabs[tabName] = []
  state.tabs[tabName].push({ ...row })
  await persistLocalState(state)
}

export async function deleteTab(tabName: string): Promise<void> {
  if (hasGatewayConfig()) {
    await gatewayRequest('deleteTab', { tabName })
    return
  }
  const state = await readLocalState()
  delete state.tabs[tabName]
  await persistLocalState(state)
}

export async function listBackupsMeta(): Promise<BackupEntry[]> {
  if (hasGatewayConfig()) {
    const res = await gatewayRequest<{ backups: BackupEntry[] }>('listBackups', {})
    return res.backups ?? []
  }
  const state = await readLocalState()
  return [...state.backups].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function saveBackupsMeta(backups: BackupEntry[]): Promise<void> {
  if (hasGatewayConfig()) {
    await gatewayRequest('saveBackupsMeta', { backups })
    return
  }
  const state = await readLocalState()
  state.backups = backups
  await persistLocalState(state)
}

/**
 * Creates the 5 workout tracking sheet tabs with their headers if missing.
 * Prepared for future workout tracking rollout.
 */
export async function ensureWorkoutTabs(): Promise<{ created: string[]; existing: string[] }> {
  const created: string[] = []
  const existing: string[] = []

  if (hasGatewayConfig()) {
    return gatewayRequest<{ created: string[]; existing: string[] }>('ensureTabs', {
      tabs: WORKOUT_TABS,
    })
  }

  const state = await readLocalState()
  for (const tabName of Object.keys(WORKOUT_TABS)) {
    if (Array.isArray(state.tabs[tabName])) {
      existing.push(tabName)
    } else {
      state.tabs[tabName] = []
      created.push(tabName)
    }
  }
  if (created.length > 0) await persistLocalState(state)
  return { created, existing }
}

export const serializers = {
  memberToRow,
  adminToRow,
  mealToRow,
  auditToRow,
  weightToRow,
}
