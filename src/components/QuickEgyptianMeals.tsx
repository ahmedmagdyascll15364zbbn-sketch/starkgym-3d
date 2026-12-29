import { useState } from 'react'
import { Flame, Loader2, Plus, UtensilsCrossed } from 'lucide-react'
import { rpc } from '@/lib/supabase'
import { calculateDailyTargets, formatNum } from '@/lib/utils'
import type { Member } from '@/lib/members'
import type { MealAnalysisResult, MemberProfileStats } from '@/lib/types'

interface PresetMeal {
  id: string
  name: string
  weight_g: number
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  note: string
}

const EGYPTIAN_MEALS: PresetMeal[] = [
  {
    id: 'eq-chicken-rice',
    name: 'صدر دجاج مشوي + أرز بسمتي',
    weight_g: 350,
    calories: 495,
    protein_g: 46,
    carbs_g: 52,
    fat_g: 10,
    note: 'وجبة بعد التمرين الكلاسيكية لبناء العضلات.',
  },
  {
    id: 'eq-qareesh',
    name: 'جبنة قريش + 3 بيض مسلوق + نص بلدي',
    weight_g: 290,
    calories: 430,
    protein_g: 37,
    carbs_g: 30,
    fat_g: 17,
    note: 'فطار مصري اقتصادي وممتاز للشبع والبروتين.',
  },
  {
    id: 'eq-foul-eggs',
    name: 'فول بالليمون والكمون + 2 بيضة',
    weight_g: 280,
    calories: 390,
    protein_g: 23,
    carbs_g: 38,
    fat_g: 15,
    note: 'طاقة ثابتة وألياف عالية قبل التمرين.',
  },
  {
    id: 'eq-oats',
    name: 'شوفان باللبن + موز + مكسرات',
    weight_g: 320,
    calories: 410,
    protein_g: 17,
    carbs_g: 58,
    fat_g: 12,
    note: 'مثالي قبل التمرين الصباحي أو للتضخيم النظيف.',
  },
  {
    id: 'eq-tuna',
    name: 'سلطة تونة بالذرة وليمون',
    weight_g: 240,
    calories: 295,
    protein_g: 30,
    carbs_g: 18,
    fat_g: 11,
    note: 'عشاء خفيف عالي البروتين وقليل السعرات.',
  },
  {
    id: 'eq-greek',
    name: 'زبادي يوناني + عسل خفيف + لوز',
    weight_g: 200,
    calories: 265,
    protein_g: 20,
    carbs_g: 22,
    fat_g: 10,
    note: 'سناك ذكي بين الوجبات يدعم هدف البروتين.',
  },
]

interface QuickEgyptianMealsProps {
  member: Member
  stats: MemberProfileStats
  onLogged: () => void
}

export function QuickEgyptianMeals({ member, stats, onLogged }: QuickEgyptianMealsProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  async function logMeal(meal: PresetMeal) {
    setBusyId(meal.id)
    setToast(null)
    const { dailyCalories, dailyProtein } = calculateDailyTargets(stats)
    const result: MealAnalysisResult = {
      meal_name: meal.name,
      estimated_weight_g: meal.weight_g,
      calories: meal.calories,
      calories_min: Math.round(meal.calories * 0.94),
      calories_max: Math.round(meal.calories * 1.06),
      protein_g: meal.protein_g,
      carbs_g: meal.carbs_g,
      fat_g: meal.fat_g,
      ingredients: [
        {
          name: meal.name,
          weight_g: meal.weight_g,
          calories: meal.calories,
          protein_g: meal.protein_g,
          carbs_g: meal.carbs_g,
          fat_g: meal.fat_g,
        },
      ],
      confidence: 95,
      daily_calorie_need: dailyCalories,
      daily_protein_goal: dailyProtein,
      meal_percentage_of_day: Math.round((meal.calories / dailyCalories) * 100),
      analysis_note: meal.note,
      source: 'n8n',
    }

    const res = await rpc('log_quick_meal', {
      member_code: member.code,
      member_name: member.member_name,
      food_name: meal.name,
      calories: meal.calories,
      protein_g: meal.protein_g,
      carbs_g: meal.carbs_g,
      fat_g: meal.fat_g,
      weight_kg: stats.weight_kg,
      weight_g: meal.weight_g,
      goal: stats.goal,
      result,
    })
    setBusyId(null)
    if (res.error) {
      setToast(`تعذر التسجيل: ${res.error.message}`)
      return
    }
    setToast(`تمت إضافة "${meal.name}" إلى يومك ✅`)
    onLogged()
  }

  return (
    <div className="stark-card p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-4 w-4 text-brand-amber" />
          <div>
            <h3 className="text-sm font-extrabold text-text-primary">إضافة سريعة (وجبات مصرية جاهزة)</h3>
            <p className="text-[11px] text-text-muted">سجّل وجبتك المعتادة بضغطة واحدة بدون تصوير.</p>
          </div>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-700/60 bg-emerald-950/35 px-3 py-2 text-xs font-bold text-emerald-300">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {EGYPTIAN_MEALS.map((meal) => (
          <button
            key={meal.id}
            type="button"
            disabled={busyId !== null}
            onClick={() => logMeal(meal)}
            className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-base/60 p-3 text-right transition-all hover:border-brand-orange/45 hover:bg-bg-elevated cursor-pointer disabled:opacity-60"
          >
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-text-primary">{meal.name}</div>
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-text-muted tabular-nums">
                <span className="inline-flex items-center gap-0.5 text-brand-amber font-bold">
                  <Flame className="h-2.5 w-2.5" />
                  {formatNum(meal.calories)}
                </span>
                <span className="text-rose-300">ب {meal.protein_g}</span>
                <span className="text-amber-300">ك {meal.carbs_g}</span>
                <span className="text-sky-300">د {meal.fat_g}</span>
              </div>
            </div>
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg stark-gradient-soft border border-brand-orange/30 text-brand-amber">
              {busyId === meal.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
