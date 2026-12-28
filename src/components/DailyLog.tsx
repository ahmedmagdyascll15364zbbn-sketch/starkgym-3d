import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Clock, Flame, Utensils } from 'lucide-react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { ResultCard } from './ResultCard'
import {
  addDaysYMD,
  formatCairoDateAr,
  formatCairoTimeAr,
  getCairoDateString,
} from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { formatNum } from '@/lib/utils'
import type { Member } from '@/lib/members'
import type { MealLogRecord } from '@/lib/types'

interface DailyLogProps {
  member: Member
  refreshKey?: string
}

export function DailyLog({ member, refreshKey }: DailyLogProps) {
  const todayCairo = getCairoDateString()
  const [selectedDate, setSelectedDate] = useState(todayCairo)
  const [selectedMeal, setSelectedMeal] = useState<MealLogRecord | null>(null)

  const query = useQuery({
    queryKey: ['member-daily-log', member.code, refreshKey],
    queryFn: async () => {
      const res = await rpc<MealLogRecord[]>('get_member_meal_logs', {
        member_code: member.code,
        limit: 200,
      })
      if (res.error || !res.data) return []
      return res.data
    },
  })

  const mealsForDay = useMemo(() => {
    const all = query.data ?? []
    return all
      .filter((m) => getCairoDateString(m.created_at) === selectedDate)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
  }, [query.data, selectedDate])

  const totals = useMemo(() => {
    return {
      count: mealsForDay.length,
      calories: Math.round(mealsForDay.reduce((s, m) => s + m.calories, 0)),
      protein: Math.round(mealsForDay.reduce((s, m) => s + m.protein_g, 0)),
      carbs: Math.round(mealsForDay.reduce((s, m) => s + m.carbs_g, 0)),
      fat: Math.round(mealsForDay.reduce((s, m) => s + m.fat_g, 0)),
    }
  }, [mealsForDay])

  const isToday = selectedDate === todayCairo

  return (
    <div className="animate-fade-up space-y-5">
      <div>
        <h1 className="text-xl font-black text-text-primary sm:text-2xl">السجل اليومي</h1>
        <p className="text-xs text-text-muted">مجمّع حسب اليوم بتوقيت القاهرة (Africa/Cairo)</p>
      </div>

      {/* Day navigation */}
      <div className="stark-card flex items-center justify-between gap-2 p-3.5">
        <Button
          type="button"
          size="icon"
          variant="secondary"
          onClick={() => setSelectedDate((d) => addDaysYMD(d, -1))}
          aria-label="اليوم السابق"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        <div className="text-center">
          <div className="text-sm font-extrabold text-text-primary">
            {isToday ? 'اليوم · ' : ''}
            {formatCairoDateAr(selectedDate)}
          </div>
          <div className="text-[11px] font-mono text-text-muted" dir="ltr">
            {selectedDate}
          </div>
        </div>

        <Button
          type="button"
          size="icon"
          variant="secondary"
          disabled={isToday}
          onClick={() => setSelectedDate((d) => addDaysYMD(d, 1))}
          aria-label="اليوم التالي"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
      </div>

      {/* Day totals */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="stark-card p-3.5 text-center">
          <div className="text-[11px] font-bold text-text-muted">الوجبات</div>
          <div className="mt-1 text-xl font-black text-text-primary tabular-nums">
            {totals.count}
          </div>
        </div>
        <div className="stark-card p-3.5 text-center">
          <div className="text-[11px] font-bold text-brand-amber">سعرات</div>
          <div className="mt-1 text-xl font-black stark-text-gradient tabular-nums">
            {formatNum(totals.calories)}
          </div>
        </div>
        <div className="stark-card p-3.5 text-center">
          <div className="text-[11px] font-bold text-red-300">بروتين</div>
          <div className="mt-1 text-xl font-black text-text-primary tabular-nums">
            {formatNum(totals.protein)}<span className="text-[11px] font-semibold text-text-muted"> جم</span>
          </div>
        </div>
        <div className="stark-card p-3.5 text-center">
          <div className="text-[11px] font-bold text-amber-300">كارب</div>
          <div className="mt-1 text-xl font-black text-text-primary tabular-nums">
            {formatNum(totals.carbs)}<span className="text-[11px] font-semibold text-text-muted"> جم</span>
          </div>
        </div>
        <div className="stark-card p-3.5 text-center col-span-2 sm:col-span-1">
          <div className="text-[11px] font-bold text-sky-300">دهون</div>
          <div className="mt-1 text-xl font-black text-text-primary tabular-nums">
            {formatNum(totals.fat)}<span className="text-[11px] font-semibold text-text-muted"> جم</span>
          </div>
        </div>
      </div>

      {/* Meal list */}
      {query.isLoading ? (
        <div className="stark-card p-8 text-center text-sm text-text-muted">جارٍ تحميل الوجبات...</div>
      ) : mealsForDay.length === 0 ? (
        <div className="stark-card p-8 text-center space-y-2">
          <Utensils className="mx-auto h-7 w-7 text-text-muted/70" />
          <p className="text-sm font-bold text-text-secondary">لا توجد وجبات مسجلة في هذا اليوم</p>
          <p className="text-xs text-text-muted">استخدم تبويب «تحليل وجبة» لإضافة أول وجبة.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {mealsForDay.map((meal) => (
            <button
              key={meal.id}
              type="button"
              onClick={() => setSelectedMeal(meal)}
              className="stark-card w-full p-4 text-right transition-all hover:border-brand-orange/40 hover:bg-bg-elevated cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[11px] text-text-muted tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-brand-amber" />
                    {formatCairoTimeAr(meal.created_at)}
                    {meal.weight_g ? ` · ${formatNum(meal.weight_g)} جم` : ''}
                  </div>
                  <h3 className="text-sm font-extrabold text-text-primary">{meal.food_name}</h3>
                  <div className="flex flex-wrap gap-3 text-[11px] tabular-nums text-text-secondary">
                    <span className="text-red-300">ب {formatNum(meal.protein_g)} جم</span>
                    <span className="text-amber-300">ك {formatNum(meal.carbs_g)} جم</span>
                    <span className="text-sky-300">د {formatNum(meal.fat_g)} جم</span>
                  </div>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1 rounded-xl stark-gradient-soft border border-brand-orange/25 px-3 py-1.5 text-sm font-black text-brand-amber tabular-nums">
                  <Flame className="h-3.5 w-3.5" />
                  {formatNum(meal.calories)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={Boolean(selectedMeal)} onOpenChange={(o) => !o && setSelectedMeal(null)}>
        <DialogContent className="max-w-2xl p-0 bg-transparent border-0 shadow-none">
          <DialogTitle className="sr-only">{selectedMeal?.food_name ?? 'تفاصيل الوجبة'}</DialogTitle>
          {selectedMeal?.result && <ResultCard result={selectedMeal.result} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
