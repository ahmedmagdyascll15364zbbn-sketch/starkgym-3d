import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Camera,
  ImagePlus,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  AlertTriangle,
} from 'lucide-react'
import { z } from 'zod'
import { Button } from './ui/button'
import { Input, Label, SelectField } from './ui/input'
import { ResultCard } from './ResultCard'
import { DailyTracker } from './DailyTracker'
import { HydrationTracker } from './HydrationTracker'
import { QuickEgyptianMeals } from './QuickEgyptianMeals'
import { analyzeMeal } from '@/lib/meal.functions'
import { rpc } from '@/lib/supabase'
import { loadSavedMemberStats, saveMemberStats, type Member } from '@/lib/members'
import { calculateDailyTargets } from '@/lib/utils'
import type {
  ActivityLevel,
  FitnessGoal,
  GenderOption,
  MealAnalysisResult,
  MemberProfileStats,
} from '@/lib/types'

const mealFormSchema = z.object({
  weight_kg: z.number().min(30, 'الوزن يجب أن يكون 30 كجم على الأقل').max(300, 'الوزن يجب ألا يتجاوز 300 كجم'),
  height_cm: z.number().min(100, 'الطول يجب أن يكون 100 سم على الأقل').max(250, 'الطول يجب ألا يتجاوز 250 سم'),
  age: z.number().min(12, 'العمر يجب أن يكون 12 سنة على الأقل').max(100, 'العمر يجب ألا يتجاوز 100 سنة'),
  weight_g: z
    .number()
    .min(5, 'وزن الطعام يجب أن يكون 5 جم على الأقل')
    .max(5000, 'وزن الطعام يجب ألا يتجاوز 5000 جم')
    .nullable(),
})

interface MealAnalyzerProps {
  member: Member
  onLogged: () => void
}

async function blobOrUrlToCompressedDataUrl(src: Blob | string): Promise<string> {
  const objectUrl = typeof src === 'string' ? src : URL.createObjectURL(src)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.crossOrigin = 'anonymous'
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('تعذر قراءة الصورة'))
      el.src = objectUrl
    })
    const maxDim = 1024
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
    const width = Math.max(1, Math.round(img.width * scale))
    const height = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('تعذر تجهيز الصورة للتحليل')
    ctx.drawImage(img, 0, 0, width, height)
    return canvas.toDataURL('image/jpeg', 0.78)
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(objectUrl)
  }
}

async function fileToDataUrl(file: File): Promise<string> {
  return blobOrUrlToCompressedDataUrl(file)
}

async function urlToDataUrl(url: string): Promise<string> {
  return blobOrUrlToCompressedDataUrl(url)
}

export function MealAnalyzer({ member, onLogged }: MealAnalyzerProps) {
  const queryClient = useQueryClient()
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const [stats, setStats] = useState<MemberProfileStats>(() => loadSavedMemberStats(member.code))
  const [foodWeightInput, setFoodWeightInput] = useState('')
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageBase64, setImageBase64] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [result, setResult] = useState<MealAnalysisResult | null>(null)

  useEffect(() => {
    saveMemberStats(member.code, stats)
  }, [member.code, stats])

  const todayQuery = useQuery({
    queryKey: ['member-today', member.code],
    queryFn: async () => {
      const res = await rpc<{
        date: string
        meals_count: number
        calories: number
        protein_g: number
        carbs_g: number
        fat_g: number
      }>('get_member_today_totals', { member_code: member.code })
      if (res.error || !res.data) {
        return { date: '', meals_count: 0, calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
      }
      return res.data
    },
  })

  const targets = calculateDailyTargets(stats)

  async function handleFileChange(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).')
      return
    }
    setError(null)
    setResult(null)
    const dataUrl = await fileToDataUrl(file)
    setImagePreview(dataUrl)
    setImageBase64(dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl)
  }

  async function handleUseSampleMeal() {
    setError(null)
    setResult(null)
    const dataUrl = await urlToDataUrl('/images/sample-meal.jpg')
    setImagePreview('/images/sample-meal.jpg')
    setImageBase64(dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl)
    setFoodWeightInput('420')
  }

  async function runAnalysis() {
    if (!imageBase64) {
      setError('يرجى التقاط أو اختيار صورة الوجبة أولًا.')
      return
    }
    const parsedFoodW = foodWeightInput.trim() ? Number(foodWeightInput) : null
    const check = mealFormSchema.safeParse({
      weight_kg: Number(stats.weight_kg),
      height_cm: Number(stats.height_cm),
      age: Number(stats.age),
      weight_g: parsedFoodW,
    })
    if (!check.success) {
      setError(check.error.issues[0]?.message ?? 'يرجى مراجعة البيانات المدخلة.')
      return
    }

    setError(null)
    setWarning(null)
    setAnalyzing(true)

    try {
      const response = await analyzeMeal({
        data: {
          member_code: member.code,
          member_name: member.member_name,
          image_base64: imageBase64,
          image_preview: imagePreview ?? undefined,
          weight_kg: check.data.weight_kg,
          height_cm: check.data.height_cm,
          age: check.data.age,
          activity_level: stats.activity_level,
          goal: stats.goal,
          gender: stats.gender,
          weight_g: check.data.weight_g,
          use_demo_fallback_on_error: true,
        },
      })

      if (!response.ok) {
        setError(response.error)
      } else {
        setResult(response.result)
        if ('warning' in response && response.warning) {
          setWarning(`تم استخدام التقدير التجريبي مؤقتًا (${response.warning})`)
        }
        onLogged()
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['member-today', member.code] }),
          queryClient.invalidateQueries({ queryKey: ['member-history', member.code] }),
          queryClient.invalidateQueries({ queryKey: ['member-daily-log', member.code] }),
        ])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء تحليل الوجبة.')
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="animate-fade-up space-y-5">
      {/* Greeting header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black text-text-primary sm:text-2xl">
            أهلًا يا {member.member_name.split(' ')[0]}
          </h1>
          <p className="text-xs text-text-muted">
            اشتراكك ساري حتى{' '}
            <span className="font-bold text-text-secondary tabular-nums" dir="ltr">
              {member.subscription_end_date}
            </span>{' '}
            · هدفك: <strong className="text-brand-amber">{stats.goal}</strong>
          </p>
        </div>
      </div>

      {/* Live Daily Tracker */}
      <DailyTracker
        mealsCount={todayQuery.data?.meals_count ?? 0}
        consumedCalories={todayQuery.data?.calories ?? 0}
        consumedProtein={todayQuery.data?.protein_g ?? 0}
        consumedCarbs={todayQuery.data?.carbs_g ?? 0}
        consumedFat={todayQuery.data?.fat_g ?? 0}
        dailyCalorieTarget={result?.daily_calorie_need ?? targets.dailyCalories}
        dailyProteinTarget={result?.daily_protein_goal ?? targets.dailyProtein}
      />

      {/* Daily Water Intake */}
      <HydrationTracker memberCode={member.code} />

      {/* 1-Tap Egyptian Gym Meals */}
      <QuickEgyptianMeals
        member={member}
        stats={stats}
        onLogged={() => {
          onLogged()
          queryClient.invalidateQueries({ queryKey: ['member-today', member.code] })
          queryClient.invalidateQueries({ queryKey: ['member-history', member.code] })
          queryClient.invalidateQueries({ queryKey: ['member-daily-log', member.code] })
          queryClient.invalidateQueries({ queryKey: ['member-streak', member.code] })
        }}
      />

      {/* Upload & Stats Form */}
      <div className="stark-card p-5 sm:p-6 space-y-5">
        {/* Image capture */}
        <div>
          <Label>صورة الوجبة</Label>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />

          {imagePreview ? (
            <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-bg-base">
              <img
                src={imagePreview}
                alt="معاينة الوجبة"
                className="h-56 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImagePreview(null)
                  setImageBase64(null)
                  setResult(null)
                }}
                className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-xl bg-black/75 px-3 py-1.5 text-xs font-bold text-red-200 backdrop-blur hover:bg-red-950/90 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                إزالة
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border-strong bg-bg-base/60 p-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl stark-gradient-soft border border-brand-orange/25">
                <Camera className="h-6 w-6 text-brand-amber" />
              </div>
              <div>
                <p className="text-sm font-bold text-text-primary">التقط صورة وجبتك أو اخترها من المعرض</p>
                <p className="mt-0.5 text-xs text-text-muted">يفضل تصوير الطبق كاملًا بإضاءة واضحة</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button type="button" size="sm" onClick={() => cameraRef.current?.click()}>
                  <Camera className="h-4 w-4" />
                  الكاميرا
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => galleryRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  المعرض
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={handleUseSampleMeal}>
                  <Sparkles className="h-3.5 w-3.5 text-brand-amber" />
                  جرّب وجبة نموذجية
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Optional food weight */}
        <div>
          <Label htmlFor="food-weight-input">وزن الطعام بالجرام (اختياري — 5 إلى 5000 جم)</Label>
          <Input
            id="food-weight-input"
            type="number"
            min={5}
            max={5000}
            inputMode="numeric"
            value={foodWeightInput}
            onChange={(e) => setFoodWeightInput(e.target.value)}
            placeholder="اتركه فارغًا ليقدّره الذكاء الاصطناعي تلقائيًا"
            className="tabular-nums"
          />
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="weight-kg-input">الوزن (كجم)</Label>
            <Input
              id="weight-kg-input"
              type="number"
              step="0.1"
              value={stats.weight_kg}
              onChange={(e) => setStats((s) => ({ ...s, weight_kg: Number(e.target.value) }))}
              className="tabular-nums"
            />
          </div>
          <div>
            <Label htmlFor="height-cm-input">الطول (سم)</Label>
            <Input
              id="height-cm-input"
              type="number"
              value={stats.height_cm}
              onChange={(e) => setStats((s) => ({ ...s, height_cm: Number(e.target.value) }))}
              className="tabular-nums"
            />
          </div>
          <div>
            <Label htmlFor="age-input">العمر</Label>
            <Input
              id="age-input"
              type="number"
              value={stats.age}
              onChange={(e) => setStats((s) => ({ ...s, age: Number(e.target.value) }))}
              className="tabular-nums"
            />
          </div>
          <div>
            <Label htmlFor="activity-select">مستوى النشاط</Label>
            <SelectField
              id="activity-select"
              value={stats.activity_level}
              onChange={(e) =>
                setStats((s) => ({ ...s, activity_level: e.target.value as ActivityLevel }))
              }
            >
              <option value="قليل">قليل</option>
              <option value="متوسط">متوسط</option>
              <option value="عالي">عالي</option>
            </SelectField>
          </div>
          <div>
            <Label htmlFor="goal-select">الهدف</Label>
            <SelectField
              id="goal-select"
              value={stats.goal}
              onChange={(e) => setStats((s) => ({ ...s, goal: e.target.value as FitnessGoal }))}
            >
              <option value="تنشيف">تنشيف</option>
              <option value="تضخيم">تضخيم</option>
              <option value="ثبات">ثبات</option>
            </SelectField>
          </div>
          <div>
            <Label htmlFor="gender-select">النوع (اختياري)</Label>
            <SelectField
              id="gender-select"
              value={stats.gender}
              onChange={(e) => setStats((s) => ({ ...s, gender: e.target.value as GenderOption }))}
            >
              <option value="">غير محدد</option>
              <option value="ذكر">ذكر</option>
              <option value="أنثى">أنثى</option>
            </SelectField>
          </div>
        </div>

        {error && (
          <div className="space-y-2.5 rounded-xl border border-red-900/60 bg-red-950/40 p-3.5 text-sm text-red-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
            <Button type="button" size="sm" variant="secondary" onClick={runAnalysis}>
              <RotateCcw className="h-3.5 w-3.5" />
              إعادة المحاولة
            </Button>
          </div>
        )}

        {warning && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-800/60 bg-amber-950/35 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{warning}</span>
          </div>
        )}

        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={analyzing || !imageBase64}
          onClick={runAnalysis}
        >
          {analyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              جارٍ تحليل الوجبة وحساب السعرات...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              تحليل الوجبة الآن
            </>
          )}
        </Button>
      </div>

      {result && <ResultCard result={result} />}
    </div>
  )
}
