import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { calculateDailyTargets } from './utils'
import type { MealAnalysisResult, N8nStatusInfo } from './types'

const DEFAULT_N8N_WEBHOOK_URL = 'https://robotanexai3.app.n8n.cloud/webhook/calorie-estimate'
const N8N_TIMEOUT_MS = 90_000

function getWebhookUrl(): string {
  return process.env.N8N_WEBHOOK_URL?.trim() || DEFAULT_N8N_WEBHOOK_URL
}

const analyzeMealSchema = z.object({
  member_code: z.string().min(1),
  member_name: z.string().min(1),
  image_base64: z.string().min(10, 'يرجى اختيار صورة للوجبة'),
  image_preview: z.string().optional(),
  weight_kg: z.number().min(30).max(300),
  height_cm: z.number().min(100).max(250),
  age: z.number().min(12).max(100),
  activity_level: z.enum(['قليل', 'متوسط', 'عالي']),
  goal: z.enum(['تنشيف', 'تضخيم', 'ثبات']),
  gender: z.enum(['ذكر', 'أنثى', '']).optional().default(''),
  weight_g: z.number().min(5).max(5000).nullable().optional().default(null),
  use_demo_fallback_on_error: z.boolean().optional().default(true),
})

export type AnalyzeMealInput = z.infer<typeof analyzeMealSchema>

function normalizeN8nResult(
  raw: Record<string, unknown>,
  input: AnalyzeMealInput,
): MealAnalysisResult {
  const { dailyCalories, dailyProtein } = calculateDailyTargets({
    weight_kg: input.weight_kg,
    height_cm: input.height_cm,
    age: input.age,
    activity_level: input.activity_level,
    goal: input.goal,
    gender: input.gender,
  })

  const num = (v: unknown, fallback = 0) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
  }

  const calories = Math.round(num(raw.calories ?? raw.estimated_calories ?? raw.total_calories, 0))
  const spread = Math.round(calories * 0.1)
  const rawIngredients = Array.isArray(raw.ingredients ?? raw.items)
    ? ((raw.ingredients ?? raw.items) as Array<Record<string, unknown>>)
    : []

  const ingredients = rawIngredients.map((item) => ({
    name: String(item.name ?? item.item ?? 'مكوّن'),
    weight_g: Math.round(num(item.weight_g ?? item.grams ?? item.weight, 0)),
    calories: Math.round(num(item.calories, 0)),
    protein_g: Math.round(num(item.protein_g ?? item.protein, 0)),
    carbs_g: Math.round(num(item.carbs_g ?? item.carbs, 0)),
    fat_g: Math.round(num(item.fat_g ?? item.fat, 0)),
  }))

  const dailyNeed = Math.round(num(raw.daily_calorie_need ?? raw.daily_calories, dailyCalories))
  const proteinGoal = Math.round(num(raw.daily_protein_goal ?? raw.protein_target, dailyProtein))

  return {
    meal_name: String(raw.meal_name ?? raw.food_name ?? raw.dish_name ?? 'وجبة محللة'),
    estimated_weight_g: Math.round(
      num(raw.estimated_weight_g ?? raw.weight_g, input.weight_g ?? 350),
    ),
    calories,
    calories_min: Math.round(num(raw.calories_min, Math.max(0, calories - spread))),
    calories_max: Math.round(num(raw.calories_max, calories + spread)),
    protein_g: Math.round(num(raw.protein_g ?? raw.protein, 0)),
    carbs_g: Math.round(num(raw.carbs_g ?? raw.carbs, 0)),
    fat_g: Math.round(num(raw.fat_g ?? raw.fat, 0)),
    ingredients,
    confidence: Math.min(100, Math.max(10, Math.round(num(raw.confidence, 85)))),
    daily_calorie_need: dailyNeed,
    daily_protein_goal: proteinGoal,
    meal_percentage_of_day: Math.round(
      num(raw.meal_percentage_of_day, dailyNeed > 0 ? (calories / dailyNeed) * 100 : 0),
    ),
    analysis_note: String(
      raw.analysis_note ??
        raw.note ??
        raw.advice ??
        'تم تقدير السعرات والماكروز بناءً على مكونات الصورة وبياناتك الشخصية.',
    ),
    source: 'n8n',
    image_preview: input.image_preview,
  }
}

function buildSmartDemoEstimate(input: AnalyzeMealInput): MealAnalysisResult {
  const { dailyCalories, dailyProtein } = calculateDailyTargets({
    weight_kg: input.weight_kg,
    height_cm: input.height_cm,
    age: input.age,
    activity_level: input.activity_level,
    goal: input.goal,
    gender: input.gender,
  })
  const w = input.weight_g ?? 380
  const scale = w / 380
  const chickenW = Math.round(160 * scale)
  const riceW = Math.round(140 * scale)
  const saladW = Math.round(65 * scale)
  const sauceW = Math.round(15 * scale)

  const protein = Math.round(44 * scale)
  const carbs = Math.round(50 * scale)
  const fat = Math.round(13 * scale)
  const calories = Math.round(protein * 4 + carbs * 4 + fat * 9)
  const spread = Math.round(calories * 0.09)

  return {
    meal_name: 'طبق دجاج مشوي متوازن مع أرز وسلطة',
    estimated_weight_g: w,
    calories,
    calories_min: Math.max(0, calories - spread),
    calories_max: calories + spread,
    protein_g: protein,
    carbs_g: carbs,
    fat_g: fat,
    ingredients: [
      {
        name: 'صدر دجاج مشوي',
        weight_g: chickenW,
        calories: Math.round(chickenW * 1.65),
        protein_g: Math.round(chickenW * 0.25),
        carbs_g: 0,
        fat_g: Math.round(chickenW * 0.036),
      },
      {
        name: 'أرز بسمتي مطبوخ',
        weight_g: riceW,
        calories: Math.round(riceW * 1.3),
        protein_g: Math.round(riceW * 0.027),
        carbs_g: Math.round(riceW * 0.28),
        fat_g: Math.round(riceW * 0.004),
      },
      {
        name: 'سلطة خضراء طازجة',
        weight_g: saladW,
        calories: Math.round(saladW * 0.35),
        protein_g: 1,
        carbs_g: Math.round(saladW * 0.07),
        fat_g: 0,
      },
      {
        name: 'طحينة خفيفة',
        weight_g: sauceW,
        calories: Math.round(sauceW * 4.2),
        protein_g: Math.round(sauceW * 0.1),
        carbs_g: Math.round(sauceW * 0.12),
        fat_g: Math.round(sauceW * 0.4),
      },
    ],
    confidence: 88,
    daily_calorie_need: dailyCalories,
    daily_protein_goal: dailyProtein,
    meal_percentage_of_day: Math.round((calories / dailyCalories) * 100),
    analysis_note:
      'تم عرض تقدير تجريبي لأن رابط n8n غير متاح حاليًا من بيئة التشغيل. بمجرد تفعيل الـ webhook سيتجه التحليل مباشرة للذكاء الاصطناعي وتُسجّل النتائج في Google Sheets.',
    source: 'demo_fallback',
    image_preview: input.image_preview,
  }
}

export const analyzeMeal = createServerFn({ method: 'POST' })
  .validator((input: unknown) => analyzeMealSchema.parse(input))
  .handler(async ({ data }) => {
    const store = await import('./store.server')
    const webhookUrl = getWebhookUrl()
    const payload = {
      member_code: data.member_code,
      member_name: data.member_name,
      image_base64: data.image_base64,
      weight_kg: data.weight_kg,
      height_cm: data.height_cm,
      age: data.age,
      activity_level: data.activity_level,
      goal: data.goal,
      gender: data.gender || undefined,
      weight_g: data.weight_g,
      weight_provided: data.weight_g !== null && data.weight_g !== undefined,
      analysis_instructions:
        data.weight_g !== null && data.weight_g !== undefined
          ? `استخدم الوزن المحدد من المستخدم (${data.weight_g} جم) كمرجع أساسي لحساب السعرات والماكروز بدقة.`
          : 'قدّر وزن الوجبة بالجرام من الصورة وحدد تفصيل كل مكوّن ونسبة الثقة باللغة العربية.',
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), N8N_TIMEOUT_MS)

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        const cleanText = text
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
        if (response.status === 413) {
          throw new Error('حجم الصورة أكبر من الحد المسموح به على خادم n8n (HTTP 413).')
        }
        throw new Error(`HTTP ${response.status}: ${(cleanText || response.statusText).slice(0, 180)}`)
      }

      const rawJson = (await response.json()) as Record<string, unknown>
      const result = normalizeN8nResult(rawJson, data)
      const log = await store.logMealAttempt({
        member_code: data.member_code,
        member_name: data.member_name,
        food_name: result.meal_name,
        calories: result.calories,
        protein_g: result.protein_g,
        carbs_g: result.carbs_g,
        fat_g: result.fat_g,
        weight_kg: data.weight_kg,
        weight_g: data.weight_g ?? result.estimated_weight_g,
        goal: data.goal,
        status: 'success',
        error_detail: '',
        result,
      })
      return { ok: true as const, result, log }
    } catch (err) {
      const errorDetail =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'انتهت مهلة الاتصال بـ n8n (90 ثانية).'
            : err.message
          : 'تعذر الاتصال بخدمة التحليل.'

      // Log failed attempt as specified in StarkGym requirements
      await store.logMealAttempt({
        member_code: data.member_code,
        member_name: data.member_name,
        food_name: 'محاولة تحليل فاشلة',
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fat_g: 0,
        weight_kg: data.weight_kg,
        weight_g: data.weight_g,
        goal: data.goal,
        status: 'error',
        error_detail: errorDetail,
        result: null,
      })

      if (data.use_demo_fallback_on_error) {
        const fallback = buildSmartDemoEstimate(data)
        const log = await store.logMealAttempt({
          member_code: data.member_code,
          member_name: data.member_name,
          food_name: fallback.meal_name,
          calories: fallback.calories,
          protein_g: fallback.protein_g,
          carbs_g: fallback.carbs_g,
          fat_g: fallback.fat_g,
          weight_kg: data.weight_kg,
          weight_g: data.weight_g ?? fallback.estimated_weight_g,
          goal: data.goal,
          status: 'success',
          error_detail: '',
          result: fallback,
        })
        return { ok: true as const, result: fallback, log, warning: errorDetail }
      }

      return { ok: false as const, error: errorDetail }
    } finally {
      clearTimeout(timer)
    }
  })

/**
 * Checks n8n webhook readiness with a GET request (does not trigger POST workflow).
 */
export const checkN8nConnection = createServerFn({ method: 'POST' }).handler(
  async (): Promise<N8nStatusInfo> => {
    const store = await import('./store.server')
    const webhookUrl = getWebhookUrl()
    const stats = await store.getLastMealLogStats()
    const started = Date.now()
    const checked_at = new Date().toISOString()

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10_000)

    try {
      const res = await fetch(webhookUrl, { method: 'GET', signal: controller.signal })
      const text = await res.text().catch(() => '')
      const latency_ms = Date.now() - started
      const active = res.status !== 404 && res.status < 500
      return {
        webhook_url: webhookUrl,
        reachable: true,
        active,
        http_status: res.status,
        response_text: text.slice(0, 500) || res.statusText,
        checked_at,
        latency_ms,
        last_request: stats.last_request,
        last_error: stats.last_error,
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'انتهت مهلة الفحص (10 ثوانٍ).'
            : err.message
          : 'تعذر الوصول إلى الرابط.'
      return {
        webhook_url: webhookUrl,
        reachable: false,
        active: false,
        http_status: null,
        response_text: message,
        checked_at,
        latency_ms: Date.now() - started,
        last_request: stats.last_request,
        last_error: stats.last_error,
      }
    } finally {
      clearTimeout(timer)
    }
  },
)
