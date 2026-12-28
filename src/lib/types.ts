export type SubscriptionType = 'شهر' | '3 شهور' | 'سنة'
export type AdminRole = 'owner' | 'full' | 'readonly'
export type ActivityLevel = 'قليل' | 'متوسط' | 'عالي'
export type FitnessGoal = 'تنشيف' | 'تضخيم' | 'ثبات'
export type GenderOption = 'ذكر' | 'أنثى' | ''
export type MealStatus = 'success' | 'error'

export interface MemberRecord {
  id: string
  code: string
  member_name: string
  phone: string
  subscription_start_date: string // YYYY-MM-DD
  subscription_end_date: string // YYYY-MM-DD
  subscription_type: SubscriptionType
  is_active: boolean
  created_at: string
}

export interface AdminRecord {
  id: string
  username: string
  display_name: string
  role: AdminRole
  passcode_hash: string
  is_active: boolean
  created_at: string
}

export interface SafeAdmin {
  id: string
  username: string
  display_name: string
  role: AdminRole
  is_active: boolean
  created_at: string
}

export interface MealIngredient {
  name: string
  weight_g: number
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export interface MealAnalysisResult {
  meal_name: string
  estimated_weight_g: number
  calories: number
  calories_min: number
  calories_max: number
  protein_g: number
  carbs_g: number
  fat_g: number
  ingredients: MealIngredient[]
  confidence: number // 0 - 100
  daily_calorie_need: number
  daily_protein_goal: number
  meal_percentage_of_day: number
  analysis_note: string
  source?: 'n8n' | 'demo_fallback'
  image_preview?: string
}

export interface MealLogRecord {
  id: string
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
  created_at: string
}

export interface AuditLogRecord {
  id: string
  member_id: string
  member_code: string
  admin_name: string
  admin_role: AdminRole
  action: string
  details: {
    summary?: string
    before?: Record<string, unknown> | null
    after?: Record<string, unknown> | null
  }
  created_at: string
}

export interface WeightLogRecord {
  id: string
  member_code: string
  weight_kg: number
  created_at: string
}

export interface SettingRecord {
  key: string
  value: string
}

export interface MemberProfileStats {
  weight_kg: number
  height_cm: number
  age: number
  activity_level: ActivityLevel
  goal: FitnessGoal
  gender: GenderOption
}

export interface AnalyticsSummary {
  total_members: number
  active_subscriptions: number
  expiring_within_week: number
  total_analyses: number
  today_analyses: number
  average_calories: number
  daily_chart: Array<{ date: string; label: string; count: number; avg_calories: number }>
}

export interface DataQualityIssue {
  severity: 'error' | 'warning'
  member_id: string
  member_code: string
  member_name: string
  issue_type: string
  message: string
}

export interface ExpiringMember extends MemberRecord {
  days_remaining: number
}

export interface BackupEntry {
  stamp: string
  created_at: string
  label: string
  members_tab: string
  meal_logs_tab: string
  members_count: number
  meal_logs_count: number
  auto: boolean
}

export interface N8nStatusInfo {
  webhook_url: string
  reachable: boolean
  active: boolean
  http_status: number | null
  response_text: string
  checked_at: string
  latency_ms: number | null
  last_request: {
    created_at: string
    member_code: string
    food_name: string
    status: MealStatus
  } | null
  last_error: {
    created_at: string
    member_code: string
    error_detail: string
  } | null
}

export interface StorageMeta {
  backend: 'google_sheets' | 'local_json_fallback'
  spreadsheet_id: string
  workout_tabs_defined: string[]
}

export interface MemberSessionInfo {
  member: MemberRecord
  token: string
  expires_at: string
}

export interface AdminSessionInfo {
  admin: SafeAdmin
  token: string
  expires_at: string
}
