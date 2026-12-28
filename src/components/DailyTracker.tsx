import { CalendarCheck2, Flame, Utensils } from 'lucide-react'
import { formatNum } from '@/lib/utils'

interface DailyTrackerProps {
  mealsCount: number
  consumedCalories: number
  consumedProtein: number
  consumedCarbs: number
  consumedFat: number
  dailyCalorieTarget: number
  dailyProteinTarget: number
}

export function DailyTracker({
  mealsCount,
  consumedCalories,
  consumedProtein,
  consumedCarbs,
  consumedFat,
  dailyCalorieTarget,
  dailyProteinTarget,
}: DailyTrackerProps) {
  const calRemaining = Math.max(0, dailyCalorieTarget - consumedCalories)
  const calOver = consumedCalories > dailyCalorieTarget ? consumedCalories - dailyCalorieTarget : 0
  const calPct = Math.min(100, Math.round((consumedCalories / Math.max(1, dailyCalorieTarget)) * 100))

  const protRemaining = Math.max(0, dailyProteinTarget - consumedProtein)
  const protPct = Math.min(100, Math.round((consumedProtein / Math.max(1, dailyProteinTarget)) * 100))

  return (
    <div className="stark-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl stark-gradient-soft border border-brand-orange/25">
            <CalendarCheck2 className="h-4 w-4 text-brand-amber" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-text-primary">يومك لحد دلوقتي</h3>
            <p className="text-[11px] text-text-muted">إجمالي بتوقيت القاهرة</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-bg-elevated px-2.5 py-1 text-[11px] font-bold text-text-secondary tabular-nums">
          <Utensils className="h-3 w-3 text-brand-amber" />
          {mealsCount} وجبة
        </span>
      </div>

      {/* Calories progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-text-secondary">
            <Flame className="h-3.5 w-3.5 text-brand-orange" />
            السعرات
          </span>
          <span className="tabular-nums text-text-primary font-bold">
            {formatNum(consumedCalories)}{' '}
            <span className="font-normal text-text-muted">/ {formatNum(dailyCalorieTarget)}</span>
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg-base">
          <div
            className="h-full rounded-full stark-gradient transition-all duration-500"
            style={{ width: `${calPct}%` }}
          />
        </div>
        <div className="text-[11px] text-text-muted tabular-nums">
          {calOver > 0 ? (
            <span className="text-red-300 font-bold">تجاوزت الهدف بـ {formatNum(calOver)} سعرة</span>
          ) : (
            <>المتبقي اليوم: <strong className="text-text-secondary">{formatNum(calRemaining)} سعرة</strong></>
          )}
        </div>
      </div>

      {/* Protein progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-text-secondary">البروتين</span>
          <span className="tabular-nums text-text-primary font-bold">
            {formatNum(consumedProtein)} جم{' '}
            <span className="font-normal text-text-muted">/ {formatNum(dailyProteinTarget)} جم</span>
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-bg-base">
          <div
            className="h-full rounded-full bg-red-500 transition-all duration-500"
            style={{ width: `${protPct}%` }}
          />
        </div>
        <div className="text-[11px] text-text-muted tabular-nums">
          {protRemaining === 0 ? (
            <span className="text-emerald-400 font-bold">وصلت لهدف البروتين اليومي!</span>
          ) : (
            <>المتبقي: <strong className="text-text-secondary">{formatNum(protRemaining)} جم</strong></>
          )}
        </div>
      </div>

      {/* Quick carbs & fat row */}
      <div className="flex items-center gap-3 border-t border-border-subtle pt-3 text-xs text-text-muted tabular-nums">
        <span>
          كارب: <strong className="text-amber-300">{formatNum(consumedCarbs)} جم</strong>
        </span>
        <span>·</span>
        <span>
          دهون: <strong className="text-sky-300">{formatNum(consumedFat)} جم</strong>
        </span>
      </div>
    </div>
  )
}
