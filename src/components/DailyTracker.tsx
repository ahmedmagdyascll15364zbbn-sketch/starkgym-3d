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

  // Smart macro targets derived from calorie & protein goals
  const dailyCarbsTarget = Math.max(
    80,
    Math.round(((dailyCalorieTarget - dailyProteinTarget * 4) * 0.6) / 4),
  )
  const dailyFatTarget = Math.max(
    35,
    Math.round(((dailyCalorieTarget - dailyProteinTarget * 4) * 0.4) / 9),
  )

  const macros = [
    {
      label: 'بروتين',
      val: consumedProtein,
      target: dailyProteinTarget,
      barClass: 'bg-rose-400',
      textClass: 'text-rose-300',
    },
    {
      label: 'كارب',
      val: consumedCarbs,
      target: dailyCarbsTarget,
      barClass: 'bg-amber-400',
      textClass: 'text-amber-300',
    },
    {
      label: 'دهون',
      val: consumedFat,
      target: dailyFatTarget,
      barClass: 'bg-sky-400',
      textClass: 'text-sky-300',
    },
  ]

  return (
    <div className="stark-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl stark-gradient-soft border border-brand-orange/30">
            <CalendarCheck2 className="h-4 w-4 text-brand-gold" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-text-primary">يومك لحد دلوقتي</h3>
            <p className="text-[11px] text-text-muted">إجمالي السعرات والماكروز بتوقيت القاهرة</p>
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
            <span className="text-rose-300 font-bold">تجاوزت الهدف بـ {formatNum(calOver)} سعرة</span>
          ) : (
            <>المتبقي اليوم: <strong className="text-brand-gold">{formatNum(calRemaining)} سعرة</strong></>
          )}
        </div>
      </div>

      {/* 3 Macro progress bars (Protein / Carbs / Fat) */}
      <div className="grid grid-cols-1 gap-2.5 border-t border-border-subtle/80 pt-3 sm:grid-cols-3">
        {macros.map((m) => {
          const pct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100))
          const rem = Math.max(0, m.target - m.val)
          return (
            <div key={m.label} className="rounded-xl border border-border-subtle/80 bg-bg-base/55 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className={`font-extrabold ${m.textClass}`}>{m.label}</span>
                <span className="tabular-nums font-bold text-text-primary">
                  {formatNum(m.val)}/{formatNum(m.target)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                <div className={`h-full rounded-full ${m.barClass} transition-all duration-500`} style={{ width: `${pct}%` }} />
              </div>
              <div className="text-[10px] text-text-muted tabular-nums">
                {rem === 0 ? (
                  <span className="text-emerald-400 font-bold">مكتمل ✓</span>
                ) : (
                  <>متبقٍ {formatNum(rem)} جم</>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
