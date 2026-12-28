import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Minus, Scale, TrendingDown, TrendingUp } from 'lucide-react'
import { Button } from './ui/button'
import { Input, Label } from './ui/input'
import { Badge } from './ui/badge'
import { formatCairoDateAr, formatCairoShortDateAr, getCairoDateString } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { formatNum } from '@/lib/utils'
import type { Member } from '@/lib/members'
import type { WeightLogRecord } from '@/lib/types'

interface WeightTrackerProps {
  member: Member
  refreshKey?: string
}

export function WeightTracker({ member, refreshKey }: WeightTrackerProps) {
  const queryClient = useQueryClient()
  const [weightInput, setWeightInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const query = useQuery({
    queryKey: ['member-weights', member.code, refreshKey],
    queryFn: async () => {
      const res = await rpc<WeightLogRecord[]>('get_member_weight_logs', {
        member_code: member.code,
      })
      if (res.error || !res.data) return []
      return res.data
    },
  })

  const logs = query.data ?? []

  const chartData = useMemo(
    () =>
      logs.map((w) => ({
        date: getCairoDateString(w.created_at),
        label: formatCairoShortDateAr(getCairoDateString(w.created_at)),
        weight: w.weight_kg,
      })),
    [logs],
  )

  const summary = useMemo(() => {
    if (logs.length === 0) return null
    const first = logs[0]
    const last = logs[logs.length - 1]
    const diff = Math.round((last.weight_kg - first.weight_kg) * 10) / 10
    return { first, last, diff }
  }, [logs])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const num = Number(weightInput)
    if (!Number.isFinite(num) || num < 30 || num > 300) {
      setMessage({ type: 'err', text: 'يرجى إدخال وزن صحيح بين 30 و 300 كجم.' })
      return
    }
    setSaving(true)
    setMessage(null)
    const res = await rpc<{ record: WeightLogRecord; updated: boolean; logs: WeightLogRecord[] }>(
      'upsert_member_weight',
      { member_code: member.code, weight_kg: num },
    )
    setSaving(false)
    if (res.error || !res.data) {
      setMessage({ type: 'err', text: res.error?.message ?? 'تعذر حفظ الوزن.' })
      return
    }
    setWeightInput('')
    setMessage({
      type: 'ok',
      text: res.data.updated
        ? `تم تحديث وزن اليوم إلى ${formatNum(res.data.record.weight_kg, 1)} كجم.`
        : `تم تسجيل وزنك اليوم: ${formatNum(res.data.record.weight_kg, 1)} كجم.`,
    })
    await queryClient.invalidateQueries({ queryKey: ['member-weights', member.code] })
  }

  return (
    <div className="animate-fade-up space-y-5">
      <div>
        <h1 className="text-xl font-black text-text-primary sm:text-2xl">متابعة وزني</h1>
        <p className="text-xs text-text-muted">
          تسجيل جديد في نفس اليوم يحدّث قيمة اليوم تلقائيًا دون تكرار الصف.
        </p>
      </div>

      {/* Add / update today's weight */}
      <form onSubmit={handleSave} className="stark-card p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor="track-weight-input">وزنك الحالي (30 – 300 كجم)</Label>
            <Input
              id="track-weight-input"
              type="number"
              step="0.1"
              min={30}
              max={300}
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder={summary ? `آخر وزن: ${formatNum(summary.last.weight_kg, 1)} كجم` : 'مثال: 82.5'}
              className="tabular-nums"
            />
          </div>
          <Button type="submit" disabled={saving || !weightInput.trim()}>
            <Scale className="h-4 w-4" />
            {saving ? 'جارٍ الحفظ...' : 'حفظ وزن اليوم'}
          </Button>
        </div>

        {message && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold ${
              message.type === 'ok'
                ? 'border border-emerald-800/60 bg-emerald-950/35 text-emerald-300'
                : 'border border-red-900/60 bg-red-950/40 text-red-200'
            }`}
          >
            {message.text}
          </div>
        )}
      </form>

      {/* Progress summary + chart */}
      {summary && (
        <div className="stark-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-text-muted">الوزن الحالي</div>
              <div className="text-3xl font-black text-text-primary tabular-nums">
                {formatNum(summary.last.weight_kg, 1)}{' '}
                <span className="text-sm font-bold text-text-muted">كجم</span>
              </div>
            </div>
            <Badge
              variant={summary.diff < 0 ? 'success' : summary.diff > 0 ? 'warning' : 'default'}
              className="px-3 py-1 text-xs"
            >
              {summary.diff < 0 ? (
                <>
                  <TrendingDown className="h-3.5 w-3.5" />
                  نزلت {formatNum(Math.abs(summary.diff), 1)} كجم عن أول تسجيل
                </>
              ) : summary.diff > 0 ? (
                <>
                  <TrendingUp className="h-3.5 w-3.5" />
                  زودت {formatNum(summary.diff, 1)} كجم عن أول تسجيل
                </>
              ) : (
                <>
                  <Minus className="h-3.5 w-3.5" />
                  ثابت منذ أول تسجيل
                </>
              )}
            </Badge>
          </div>

          <div className="h-56 w-full pt-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid stroke="#2b2622" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#8f8479"
                  tick={{ fill: '#8f8479', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                  padding={{ left: 10, right: 10 }}
                />
                <YAxis
                  domain={['dataMin - 1', 'dataMax + 1']}
                  stroke="#8f8479"
                  tick={{ fill: '#8f8479', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1c1917',
                    borderColor: '#3d352f',
                    borderRadius: '12px',
                    color: '#faf6f1',
                  }}
                  formatter={(val: number) => [`${formatNum(val, 1)} كجم`, 'الوزن']}
                />
                <Line
                  type="monotone"
                  dataKey="weight"
                  stroke="#f97316"
                  strokeWidth={3}
                  dot={{ fill: '#e53935', stroke: '#faf6f1', strokeWidth: 2, r: 4 }}
                  activeDot={{ r: 6, fill: '#f97316' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* History list */}
      <div className="stark-card p-5 space-y-3">
        <h2 className="text-sm font-extrabold text-text-primary">سجل القياسات السابقة</h2>
        {query.isLoading ? (
          <p className="py-4 text-center text-xs text-text-muted">جارٍ التحميل...</p>
        ) : logs.length === 0 ? (
          <p className="py-4 text-center text-xs text-text-muted">لا توجد قياسات مسجلة بعد.</p>
        ) : (
          <div className="divide-y divide-border-subtle">
            {[...logs].reverse().map((w, idx, arr) => {
              const prev = arr[idx + 1]
              const stepDiff = prev ? Math.round((w.weight_kg - prev.weight_kg) * 10) / 10 : null
              return (
                <div key={w.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="text-text-secondary">
                    {formatCairoDateAr(getCairoDateString(w.created_at))}
                  </span>
                  <div className="flex items-center gap-2.5 tabular-nums">
                    {stepDiff !== null && stepDiff !== 0 && (
                      <span
                        className={`text-[11px] font-bold ${
                          stepDiff < 0 ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {stepDiff > 0 ? `+${stepDiff}` : stepDiff}
                      </span>
                    )}
                    <span className="font-black text-text-primary">
                      {formatNum(w.weight_kg, 1)} كجم
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
