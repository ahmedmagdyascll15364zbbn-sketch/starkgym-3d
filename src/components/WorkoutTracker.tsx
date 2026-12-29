import { useEffect, useMemo, useState } from 'react'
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
import {
  CheckCircle2,
  Dumbbell,
  Flame,
  ListChecks,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react'
import { Button } from './ui/button'
import { Input, Label, SelectField } from './ui/input'
import { Badge } from './ui/badge'
import { Tilt3DCard } from './ui/Tilt3DCard'
import { formatCairoDateAr } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { formatNum } from '@/lib/utils'
import type { Member } from '@/lib/members'
import type {
  CustomExerciseRecord,
  MuscleGroup,
  WorkoutPRRecord,
  WorkoutPlanDay,
  WorkoutPlanRecord,
  WorkoutSessionRecord,
} from '@/lib/types'

interface ActiveExercise {
  id: string
  exercise_name: string
  muscle_group: MuscleGroup
  sets: Array<{ weight_kg: string; reps: string; done: boolean }>
}

const MUSCLE_GROUPS: MuscleGroup[] = ['صدر', 'ظهر', 'أكتاف', 'ذراعين', 'رجلين', 'بطن', 'كارديو']

interface WorkoutTrackerProps {
  member: Member
  onLogged?: () => void
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    setTimeout(() => {
      osc.stop()
      ctx.close().catch(() => undefined)
    }, 260)
  } catch {
    // Ignore audio restrictions
  }
}

export function WorkoutTracker({ member, onLogged }: WorkoutTrackerProps) {
  const queryClient = useQueryClient()
  const [subTab, setSubTab] = useState<'active' | 'plans' | 'progress'>('active')
  const [sessionName, setSessionName] = useState('تمرين اليوم')
  const [notes, setNotes] = useState('')
  const [exercises, setExercises] = useState<ActiveExercise[]>([
    {
      id: 'init-1',
      exercise_name: 'بنش برس بالبار',
      muscle_group: 'صدر',
      sets: [
        { weight_kg: '60', reps: '10', done: false },
        { weight_kg: '70', reps: '8', done: false },
      ],
    },
  ])
  const [newExName, setNewExName] = useState('')
  const [newExMuscle, setNewExMuscle] = useState<MuscleGroup>('صدر')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [selectedProgressEx, setSelectedProgressEx] = useState<string>('')

  // Smart Rest Timer
  const [timerPreset, setTimerPreset] = useState(90)
  const [timerLeft, setTimerLeft] = useState(90)
  const [timerRunning, setTimerRunning] = useState(false)

  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false)
          playBeep()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [timerRunning])

  const plansQuery = useQuery({
    queryKey: ['workout-plans', member.code],
    queryFn: async () => {
      const res = await rpc<{
        plans: WorkoutPlanRecord[]
        presets: Array<{ name: string; days: WorkoutPlanDay[] }>
      }>('get_workout_plans', { member_code: member.code })
      return res.data ?? { plans: [], presets: [] }
    },
  })

  const historyQuery = useQuery({
    queryKey: ['workout-history', member.code],
    queryFn: async () => {
      const res = await rpc<{ sessions: WorkoutSessionRecord[]; prs: WorkoutPRRecord[] }>(
        'get_workout_history',
        { member_code: member.code },
      )
      return res.data ?? { sessions: [], prs: [] }
    },
  })

  const customExQuery = useQuery({
    queryKey: ['workout-custom-ex', member.code],
    queryFn: async () => {
      const res = await rpc<CustomExerciseRecord[]>('get_custom_exercises', {
        member_code: member.code,
      })
      return res.data ?? []
    },
  })

  function startRestTimer(seconds: number) {
    setTimerPreset(seconds)
    setTimerLeft(seconds)
    setTimerRunning(true)
  }

  function loadDayIntoActive(day: WorkoutPlanDay) {
    setSessionName(day.name)
    setExercises(
      day.exercises.map((ex, i) => ({
        id: `day-${Date.now()}-${i}`,
        exercise_name: ex.name,
        muscle_group: ex.muscle_group,
        sets: Array.from({ length: Math.max(1, ex.target_sets) }, () => ({
          weight_kg: '',
          reps: '',
          done: false,
        })),
      })),
    )
    setSubTab('active')
    setFeedback({ type: 'ok', text: `تم تحميل يوم "${day.name}" — ابدأ بتسجيل أوزانك!` })
  }

  async function handleAdoptPreset(preset: { name: string; days: WorkoutPlanDay[] }) {
    const res = await rpc<WorkoutPlanRecord>('save_workout_plan', {
      member_code: member.code,
      name: preset.name,
      days: preset.days,
      is_active: true,
    })
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    setFeedback({ type: 'ok', text: `تم حفظ خطة "${preset.name}" في حسابك.` })
    queryClient.invalidateQueries({ queryKey: ['workout-plans', member.code] })
  }

  async function handleAddExercise(e: React.FormEvent) {
    e.preventDefault()
    const clean = newExName.trim()
    if (!clean) return
    setExercises((prev) => [
      ...prev,
      {
        id: `ex-${Date.now()}`,
        exercise_name: clean,
        muscle_group: newExMuscle,
        sets: [{ weight_kg: '', reps: '', done: false }],
      },
    ])
    setNewExName('')
    await rpc('add_custom_exercise', {
      member_code: member.code,
      name: clean,
      muscle_group: newExMuscle,
    })
    queryClient.invalidateQueries({ queryKey: ['workout-custom-ex', member.code] })
  }

  function updateSet(exId: string, idx: number, field: 'weight_kg' | 'reps', val: string) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exId
          ? {
              ...ex,
              sets: ex.sets.map((s, i) => (i === idx ? { ...s, [field]: val } : s)),
            }
          : ex,
      ),
    )
  }

  function toggleSetDone(exId: string, idx: number) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exId
          ? {
              ...ex,
              sets: ex.sets.map((s, i) => {
                if (i !== idx) return s
                const next = !s.done
                if (next) startRestTimer(timerPreset)
                return { ...s, done: next }
              }),
            }
          : ex,
      ),
    )
  }

  async function handleFinishSession() {
    const payloadExercises = exercises
      .map((ex) => ({
        exercise_name: ex.exercise_name,
        muscle_group: ex.muscle_group,
        sets: ex.sets
          .map((s, idx) => ({
            set_number: idx + 1,
            weight_kg: Number(s.weight_kg) || 0,
            reps: Number(s.reps) || 0,
          }))
          .filter((s) => s.reps > 0),
      }))
      .filter((ex) => ex.sets.length > 0)

    if (payloadExercises.length === 0) {
      setFeedback({ type: 'err', text: 'أدخل على الأقل مجموعة واحدة بعدّات صحيحة قبل حفظ التمرين.' })
      return
    }

    setSaving(true)
    setFeedback(null)
    const res = await rpc<WorkoutSessionRecord>('save_workout_session', {
      member_code: member.code,
      session_name: sessionName,
      notes,
      exercises: payloadExercises,
    })
    setSaving(false)
    if (res.error || !res.data) {
      setFeedback({ type: 'err', text: res.error?.message ?? 'تعذر حفظ التمرين.' })
      return
    }
    setFeedback({
      type: 'ok',
      text:
        res.data.pr_count > 0
          ? `عاش! تم حفظ التمرين (${formatNum(res.data.total_volume_kg)} كجم) وتسجيل ${res.data.pr_count} رقم قياسي جديد 🏆`
          : `تم حفظ التمرين بنجاح — إجمالي الحجم: ${formatNum(res.data.total_volume_kg)} كجم.`,
    })
    setNotes('')
    onLogged?.()
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['workout-history', member.code] }),
      queryClient.invalidateQueries({ queryKey: ['member-streak', member.code] }),
    ])
  }

  const prs = historyQuery.data?.prs ?? []
  const sessions = historyQuery.data?.sessions ?? []
  const chartExName = selectedProgressEx || prs[0]?.exercise_name || ''

  const strengthSeries = useMemo(() => {
    if (!chartExName) return []
    const pts: Array<{ date: string; maxWeight: number; e1rm: number }> = []
    for (const s of [...sessions].reverse()) {
      const match = s.exercises.find(
        (e) => e.exercise_name.toLowerCase() === chartExName.toLowerCase(),
      )
      if (!match || match.sets.length === 0) continue
      const maxWeight = Math.max(...match.sets.map((st) => st.weight_kg))
      const e1rm = Math.max(
        ...match.sets.map((st) =>
          st.reps === 1 ? st.weight_kg : Math.round(st.weight_kg * (1 + st.reps / 30) * 10) / 10,
        ),
      )
      pts.push({ date: s.session_date.slice(5), maxWeight, e1rm })
    }
    return pts
  }, [sessions, chartExName])

  const timerPct = timerPreset > 0 ? Math.max(0, Math.min(100, (timerLeft / timerPreset) * 100)) : 0

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black text-text-primary sm:text-2xl">نظام التمارين والأرقام</h1>
          <p className="text-xs text-text-muted">خطط أسبوعية · مؤقت راحة ذكي · كشف PRs تلقائي</p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-bg-elevated/70 p-1">
          {(
            [
              { id: 'active', label: 'حصة نشطة', icon: Dumbbell },
              { id: 'plans', label: 'خططي', icon: ListChecks },
              { id: 'progress', label: 'أرقامي', icon: Trophy },
            ] as const
          ).map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'stark-gradient text-white shadow-sm'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                <Icon className="h-3 w-3" />
                {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold ${
            feedback.type === 'ok'
              ? 'border border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
              : 'border border-red-900/60 bg-red-950/40 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subTab === 'active' && (
        <div className="space-y-4">
          {/* Smart Rest Timer Card */}
          <div className="stark-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl stark-gradient-soft border border-brand-orange/30">
                <Timer className="h-5 w-5 text-brand-amber" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-text-muted">مؤقت الراحة بين المجموعات</div>
                <div className="text-2xl font-black text-text-primary tabular-nums leading-none">
                  {Math.floor(timerLeft / 60)}:{String(timerLeft % 60).padStart(2, '0')}
                </div>
                <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-bg-base">
                  <div
                    className="h-full stark-gradient transition-all duration-500"
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[60, 90, 120, 180].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => startRestTimer(sec)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                    timerPreset === sec
                      ? 'bg-brand-orange/20 text-brand-amber border border-brand-orange/40'
                      : 'bg-bg-elevated text-text-secondary border border-border-subtle hover:text-text-primary'
                  }`}
                >
                  {sec}ث
                </button>
              ))}
              <Button
                type="button"
                size="icon"
                variant="secondary"
                onClick={() => setTimerRunning((r) => !r)}
                aria-label={timerRunning ? 'إيقاف مؤقت' : 'تشغيل المؤقت'}
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => {
                  setTimerRunning(false)
                  setTimerLeft(timerPreset)
                }}
                aria-label="إعادة ضبط المؤقت"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* Session header */}
          <div className="stark-card p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="w-session-name">اسم الحصة</Label>
                <Input
                  id="w-session-name"
                  value={sessionName}
                  onChange={(e) => setSessionName(e.target.value)}
                  placeholder="مثال: Push — صدر وأكتاف"
                />
              </div>
              <div>
                <Label htmlFor="w-session-notes">ملاحظات (اختياري)</Label>
                <Input
                  id="w-session-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="الأداء ممتاز / زوّدت الوزن..."
                />
              </div>
            </div>
          </div>

          {/* Exercises List */}
          <div className="space-y-3">
            {exercises.map((ex) => (
              <div key={ex.id} className="stark-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-text-primary">{ex.exercise_name}</h3>
                    <Badge variant="brand">{ex.muscle_group}</Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                    className="rounded-lg p-1.5 text-text-muted hover:bg-red-950/50 hover:text-red-300 cursor-pointer"
                    aria-label="حذف التمرين"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-2">
                  {ex.sets.map((s, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <span className="col-span-2 text-center font-black text-text-muted tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="col-span-4">
                        <Input
                          type="number"
                          step="0.5"
                          placeholder="وزن (كجم)"
                          value={s.weight_kg}
                          onChange={(e) => updateSet(ex.id, idx, 'weight_kg', e.target.value)}
                          className="h-9 text-center tabular-nums"
                        />
                      </div>
                      <div className="col-span-4">
                        <Input
                          type="number"
                          placeholder="عدّات"
                          value={s.reps}
                          onChange={(e) => updateSet(ex.id, idx, 'reps', e.target.value)}
                          className="h-9 text-center tabular-nums"
                        />
                      </div>
                      <div className="col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => toggleSetDone(ex.id, idx)}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                            s.done
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                              : 'bg-bg-base border-border-subtle text-text-muted hover:border-brand-orange/40'
                          }`}
                          title="إنهاء المجموعة وتشغيل الراحة"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setExercises((prev) =>
                      prev.map((item) =>
                        item.id === ex.id
                          ? {
                              ...item,
                              sets: [
                                ...item.sets,
                                {
                                  weight_kg: item.sets[item.sets.length - 1]?.weight_kg ?? '',
                                  reps: item.sets[item.sets.length - 1]?.reps ?? '',
                                  done: false,
                                },
                              ],
                            }
                          : item,
                      ),
                    )
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  إضافة مجموعة
                </Button>
              </div>
            ))}
          </div>

          {/* Add Custom Exercise */}
          <form onSubmit={handleAddExercise} className="stark-card p-4 space-y-3">
            <div className="text-xs font-extrabold text-text-secondary">إضافة تمرين جديد للحصة</div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={newExName}
                onChange={(e) => setNewExName(e.target.value)}
                placeholder="مثال: تجميع مائل بالبار"
                className="flex-1"
              />
              <SelectField
                value={newExMuscle}
                onChange={(e) => setNewExMuscle(e.target.value as MuscleGroup)}
                className="sm:w-32"
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </SelectField>
              <Button type="submit" variant="secondary">
                <Plus className="h-4 w-4" />
                إضافة
              </Button>
            </div>
            {(customExQuery.data?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {customExQuery.data!.slice(0, 6).map((cx) => (
                  <button
                    key={cx.id}
                    type="button"
                    onClick={() =>
                      setExercises((prev) => [
                        ...prev,
                        {
                          id: `cx-${Date.now()}`,
                          exercise_name: cx.name,
                          muscle_group: cx.muscle_group,
                          sets: [{ weight_kg: '', reps: '', done: false }],
                        },
                      ])
                    }
                    className="rounded-lg border border-border-subtle bg-bg-base/70 px-2.5 py-1 text-[11px] font-bold text-text-secondary hover:border-brand-orange/40 hover:text-text-primary cursor-pointer"
                  >
                    + {cx.name}
                  </button>
                ))}
              </div>
            )}
          </form>

          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={saving}
            onClick={handleFinishSession}
          >
            <Flame className="h-4 w-4" />
            {saving ? 'جارٍ حفظ الحصة وحساب الأرقام القياسية...' : 'إنهاء وحفظ التمرين'}
          </Button>
        </div>
      )}

      {subTab === 'plans' && (
        <div className="space-y-4">
          {(plansQuery.data?.plans.length ?? 0) > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-extrabold text-text-primary">خططك المحفوظة</h2>
              {plansQuery.data!.plans.map((plan) => (
                <div key={plan.id} className="stark-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-text-primary">{plan.name}</span>
                    <Badge variant="success">مفعّلة</Badge>
                  </div>
                  <div className="space-y-2">
                    {plan.days.map((day, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-base/60 p-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-text-primary">{day.name}</div>
                          <div className="text-[11px] text-text-muted">
                            {day.exercises.length} تمارين
                          </div>
                        </div>
                        <Button type="button" size="sm" onClick={() => loadDayIntoActive(day)}>
                          ابدأ التمرين
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-text-primary">خطط StarkGym الجاهزة</h2>
            {(plansQuery.data?.presets ?? []).map((preset) => (
              <Tilt3DCard key={preset.name} intensity={3.5} className="stark-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-text-primary">{preset.name}</div>
                    <div className="text-[11px] text-text-muted">
                      {preset.days.map((d) => d.name.split('—')[0].trim()).join(' · ')}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleAdoptPreset(preset)}
                  >
                    حفظ في خططي
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {preset.days.map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => loadDayIntoActive(d)}
                      className="rounded-lg border border-brand-orange/30 bg-brand-orange/10 px-3 py-1.5 text-[11px] font-bold text-brand-amber hover:bg-brand-orange/20 cursor-pointer"
                    >
                      ابدأ {d.name.split('—')[0].trim()}
                    </button>
                  ))}
                </div>
              </Tilt3DCard>
            ))}
          </div>
        </div>
      )}

      {subTab === 'progress' && (
        <div className="space-y-4">
          {prs.length > 0 && (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {prs.slice(0, 6).map((pr) => (
                  <Tilt3DCard key={pr.exercise_name} intensity={5} className="stark-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-text-primary">
                          {pr.exercise_name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-text-muted">
                          {pr.muscle_group} · {pr.achieved_at}
                        </div>
                      </div>
                      <Trophy className="h-4 w-4 text-brand-gold shrink-0" />
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-lg font-black stark-text-gradient">
                        {pr.best_weight_kg} كجم × {pr.best_reps}
                      </span>
                      <span className="text-[11px] font-bold text-text-secondary">
                        1RM ≈ {pr.estimated_1rm} كجم
                      </span>
                    </div>
                  </Tilt3DCard>
                ))}
              </div>

              {/* Strength Progression Chart */}
              <div className="stark-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-text-primary">تطور القوة (1RM)</h3>
                  <SelectField
                    value={chartExName}
                    onChange={(e) => setSelectedProgressEx(e.target.value)}
                    className="h-9 w-auto min-w-[160px] text-xs"
                  >
                    {prs.map((p) => (
                      <option key={p.exercise_name} value={p.exercise_name}>
                        {p.exercise_name}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="h-48 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={strengthSeries} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                      <CartesianGrid stroke="#2d2520" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="date" stroke="#988b7f" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis stroke="#988b7f" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1c1714', borderColor: '#463a32', borderRadius: '12px' }}
                        formatter={(val: number) => [`${val} كجم`, '1RM تقديري']}
                      />
                      <Line
                        type="monotone"
                        dataKey="e1rm"
                        stroke="#ffb340"
                        strokeWidth={3}
                        dot={{ fill: '#ff3b30', stroke: '#fcf7f0', strokeWidth: 2, r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {/* Session History */}
          <div className="stark-card p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-text-primary">سجل الحصص السابقة</h3>
            {sessions.length === 0 ? (
              <p className="py-4 text-center text-xs text-text-muted">
                لم تسجّل أي حصة تمرين بعد — ابدأ من تبويب «حصة نشطة».
              </p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {sessions.map((s) => (
                  <div key={s.id} className="py-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-text-primary">{s.session_name}</span>
                      <div className="flex items-center gap-2">
                        {s.pr_count > 0 && <Badge variant="brand">🏆 {s.pr_count} PR</Badge>}
                        <span className="font-black text-brand-amber tabular-nums">
                          {formatNum(s.total_volume_kg)} كجم حجم
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] text-text-muted">
                      {formatCairoDateAr(s.session_date)} · {s.exercises.length} تمارين
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
