import { useEffect, useState } from 'react'
import { Droplets, Minus, Plus, RotateCcw } from 'lucide-react'
import { getCairoDateString } from '@/lib/cairo-time'
import { formatNum } from '@/lib/utils'

interface HydrationTrackerProps {
  memberCode: string
  goalMl?: number
}

const STORAGE_PREFIX = 'starkgym_water_v1'

export function HydrationTracker({ memberCode, goalMl = 3000 }: HydrationTrackerProps) {
  const today = getCairoDateString()
  const key = `${STORAGE_PREFIX}_${memberCode}_${today}`
  const [ml, setMl] = useState(0)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const saved = Number(window.localStorage.getItem(key) || '0')
      setMl(Number.isFinite(saved) && saved >= 0 ? saved : 0)
    } catch {
      setMl(0)
    }
  }, [key])

  function updateMl(next: number) {
    const clamped = Math.max(0, Math.min(8000, next))
    setMl(clamped)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, String(clamped))
    }
  }

  const pct = Math.min(100, Math.round((ml / Math.max(1, goalMl)) * 100))
  const cups = Math.round(ml / 250)

  return (
    <div className="stark-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* Animated liquid gauge orb */}
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-cyan-400/35 bg-slate-950/90 shadow-[0_0_20px_rgba(34,211,238,0.18)]">
            <div
              className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-cyan-500/85 via-sky-400/75 to-cyan-300/65 transition-all duration-700"
              style={{ height: `${pct}%` }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <Droplets className="h-5 w-5 text-white drop-shadow" />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-extrabold text-text-primary">شرب المياه اليوم</h3>
            <div className="mt-0.5 text-lg font-black text-cyan-300 tabular-nums leading-none">
              {formatNum(ml)} <span className="text-xs font-bold text-text-muted">/ {formatNum(goalMl)} مل</span>
            </div>
            <div className="mt-1 text-[11px] text-text-muted tabular-nums">
              {cups} كوب · {pct >= 100 ? 'أنجزت هدف المياه!' : `متبقٍ ${formatNum(Math.max(0, goalMl - ml))} مل`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => updateMl(0)}
          className="rounded-lg p-1.5 text-text-muted hover:bg-bg-elevated hover:text-text-primary cursor-pointer"
          title="تصفير اليوم"
          aria-label="تصفير عداد المياه"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => updateMl(ml + 250)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-cyan-400/30 bg-cyan-500/12 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          كوب (250 مل)
        </button>
        <button
          type="button"
          onClick={() => updateMl(ml + 500)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-sky-400/30 bg-sky-500/12 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          زجاجة (500 مل)
        </button>
        <button
          type="button"
          disabled={ml === 0}
          onClick={() => updateMl(ml - 250)}
          className="inline-flex items-center justify-center rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs font-bold text-text-secondary hover:text-text-primary disabled:opacity-40 cursor-pointer"
          aria-label="إنقاص 250 مل"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
