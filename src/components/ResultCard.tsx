import { motion } from 'framer-motion'
import { Scale, Sparkles, Target, AlertCircle } from 'lucide-react'
import { Badge } from './ui/badge'
import { Tilt3DCard } from './ui/Tilt3DCard'
import { Macro3DChart } from './three/Macro3DChart'
import { formatNum } from '@/lib/utils'
import type { MealAnalysisResult } from '@/lib/types'

interface ResultCardProps {
  result: MealAnalysisResult
  compact?: boolean
}

export function ResultCard({ result, compact = false }: ResultCardProps) {
  const macroTotalCals = Math.max(
    1,
    result.protein_g * 4 + result.carbs_g * 4 + result.fat_g * 9,
  )
  const proteinPct = Math.round(((result.protein_g * 4) / macroTotalCals) * 100)
  const carbsPct = Math.round(((result.carbs_g * 4) / macroTotalCals) * 100)
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct)

  const proteinOfDaily =
    result.daily_protein_goal > 0
      ? Math.min(100, Math.round((result.protein_g / result.daily_protein_goal) * 100))
      : 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <Tilt3DCard intensity={2.8} className="stark-card-elevated">
        {!compact && result.image_preview && (
          <div className="relative h-48 w-full overflow-hidden border-b border-border-subtle/70 bg-bg-base">
            <img
              src={result.image_preview}
              alt={result.meal_name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-bg-surface/95 via-bg-surface/15 to-transparent" />
            <div className="absolute bottom-3 right-4 left-4 flex items-center justify-between gap-2">
              <Badge variant={result.confidence >= 80 ? 'success' : 'warning'}>
                ثقة التحليل {result.confidence}%
              </Badge>
              {result.source === 'demo_fallback' && (
                <Badge variant="warning">وضع المعاينة</Badge>
              )}
            </div>
          </div>
        )}

        <div className="p-5 sm:p-6 space-y-5">
          {/* Header with Interactive 3D Macro Torus */}
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 text-center sm:text-right">
              <h3 className="text-lg font-black leading-snug text-text-primary sm:text-xl">
                {result.meal_name}
              </h3>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-text-muted sm:justify-start">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Scale className="h-3.5 w-3.5 text-brand-amber" />
                  الوزن التقديري: {formatNum(result.estimated_weight_g)} جم
                </span>
                {!result.image_preview && (
                  <Badge variant={result.confidence >= 80 ? 'success' : 'warning'}>
                    ثقة {result.confidence}%
                  </Badge>
                )}
                {!result.image_preview && result.source === 'demo_fallback' && (
                  <Badge variant="warning">تقدير تجريبي</Badge>
                )}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-brand-orange/25 bg-brand-orange/10 px-3 py-1.5 text-xs font-bold text-text-secondary tabular-nums">
                المدى التقديري: <strong className="text-brand-amber">{formatNum(result.calories_min)} – {formatNum(result.calories_max)}</strong> سعرة
              </div>
            </div>

            <Macro3DChart
              calories={result.calories}
              proteinG={result.protein_g}
              carbsG={result.carbs_g}
              fatG={result.fat_g}
            />
          </div>

          {/* Macro breakdown tiles */}
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-bg-elevated/85 px-3 py-2.5 border border-red-500/20">
                <div className="text-[11px] font-bold text-red-300">بروتين</div>
                <div className="mt-0.5 text-lg font-black text-text-primary tabular-nums">
                  {formatNum(result.protein_g)}
                  <span className="mr-0.5 text-[11px] font-semibold text-text-muted">جم</span>
                </div>
                <div className="text-[10px] text-text-muted tabular-nums">{proteinPct}%</div>
              </div>
              <div className="rounded-xl bg-bg-elevated/85 px-3 py-2.5 border border-amber-500/20">
                <div className="text-[11px] font-bold text-amber-300">كارب</div>
                <div className="mt-0.5 text-lg font-black text-text-primary tabular-nums">
                  {formatNum(result.carbs_g)}
                  <span className="mr-0.5 text-[11px] font-semibold text-text-muted">جم</span>
                </div>
                <div className="text-[10px] text-text-muted tabular-nums">{carbsPct}%</div>
              </div>
              <div className="rounded-xl bg-bg-elevated/85 px-3 py-2.5 border border-sky-400/20">
                <div className="text-[11px] font-bold text-sky-300">دهون</div>
                <div className="mt-0.5 text-lg font-black text-text-primary tabular-nums">
                  {formatNum(result.fat_g)}
                  <span className="mr-0.5 text-[11px] font-semibold text-text-muted">جم</span>
                </div>
                <div className="text-[10px] text-text-muted tabular-nums">{fatPct}%</div>
              </div>
            </div>

            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-bg-base">
              <div className="bg-red-500 transition-all duration-500" style={{ width: `${proteinPct}%` }} />
              <div className="bg-amber-500 transition-all duration-500" style={{ width: `${carbsPct}%` }} />
              <div className="bg-sky-400 transition-all duration-500" style={{ width: `${fatPct}%` }} />
            </div>
          </div>

          {/* Daily needs comparison */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-text-muted">
                <Target className="h-3.5 w-3.5 text-brand-orange" />
                الاحتياج اليومي
              </div>
              <div className="mt-1 text-base font-black text-text-primary tabular-nums">
                {formatNum(result.daily_calorie_need)}{' '}
                <span className="text-xs font-semibold text-text-muted">سعرة</span>
              </div>
            </div>
            <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3">
              <div className="text-[11px] font-bold text-text-muted">نسبة الوجبة من اليوم</div>
              <div className="mt-1 text-base font-black text-brand-amber tabular-nums">
                {formatNum(result.meal_percentage_of_day)}%
              </div>
            </div>
            <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3">
              <div className="text-[11px] font-bold text-text-muted">هدف البروتين اليومي</div>
              <div className="mt-1 text-base font-black text-text-primary tabular-nums">
                {formatNum(result.daily_protein_goal)} جم{' '}
                <span className="text-[11px] font-bold text-emerald-400">({proteinOfDaily}%)</span>
              </div>
            </div>
          </div>

          {/* Ingredients breakdown */}
          {result.ingredients.length > 0 && (
            <div>
              <h4 className="mb-2.5 text-xs font-extrabold text-text-secondary">تفصيل المكونات</h4>
              <div className="divide-y divide-border-subtle/70 rounded-xl border border-border-subtle bg-bg-base/55">
                {result.ingredients.map((ing, i) => (
                  <div
                    key={`${ing.name}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-text-primary">{ing.name}</div>
                      <div className="text-[11px] text-text-muted tabular-nums">
                        {formatNum(ing.weight_g)} جم · ب {formatNum(ing.protein_g)} · ك{' '}
                        {formatNum(ing.carbs_g)} · د {formatNum(ing.fat_g)}
                      </div>
                    </div>
                    <span className="font-extrabold text-brand-amber tabular-nums">
                      {formatNum(ing.calories)} سعرة
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Analysis note */}
          {result.analysis_note && (
            <div className="flex items-start gap-2.5 rounded-xl border border-brand-orange/20 bg-brand-orange/8 p-3.5 text-xs leading-relaxed text-text-secondary">
              {result.source === 'demo_fallback' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              ) : (
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-amber" />
              )}
              <p>{result.analysis_note}</p>
            </div>
          )}
        </div>
      </Tilt3DCard>
    </motion.div>
  )
}
