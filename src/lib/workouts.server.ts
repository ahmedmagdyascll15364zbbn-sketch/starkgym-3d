import crypto from 'node:crypto'
import { addDaysYMD, getCairoDateString } from './cairo-time'
import { SHEET_TABS, appendRow, readTab, writeTab } from './sheets.server'
import type {
  AdminCoachInsights,
  CustomExerciseRecord,
  FitnessGoal,
  MemberStreakInfo,
  MuscleGroup,
  WorkoutExerciseInput,
  WorkoutExerciseRecord,
  WorkoutPRRecord,
  WorkoutPlanDay,
  WorkoutPlanRecord,
  WorkoutSessionRecord,
  WorkoutSetRecord,
} from './types'

const PLAN_TAB = 'workout_plans'
const SESSION_TAB = 'workout_sessions'
const EXERCISE_TAB = 'workout_exercises'
const SET_TAB = 'workout_sets'
const CUSTOM_EX_TAB = 'workout_custom_exercises'

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`
}

function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0
  if (reps === 1) return Math.round(weightKg * 10) / 10
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10
}

export const PRESET_WORKOUT_PLANS: Array<{ name: string; days: WorkoutPlanDay[] }> = [
  {
    name: 'Push / Pull / Legs (3–6 أيام)',
    days: [
      {
        name: 'Push — صدر وأكتاف وتراي',
        exercises: [
          { name: 'بنش برس بالبار', muscle_group: 'صدر', target_sets: 4, target_reps: '6–10' },
          { name: 'تجميع عالي بالدمبل', muscle_group: 'صدر', target_sets: 3, target_reps: '8–12' },
          { name: 'ضغط أكتاف بالدمبل', muscle_group: 'أكتاف', target_sets: 3, target_reps: '8–12' },
          { name: 'رفرفة جانبي', muscle_group: 'أكتاف', target_sets: 4, target_reps: '12–15' },
          { name: 'ترايسبس بوش داون بالحبل', muscle_group: 'ذراعين', target_sets: 3, target_reps: '10–15' },
        ],
      },
      {
        name: 'Pull — ظهر وباي',
        exercises: [
          { name: 'سحب عالي أمامي (Lat Pulldown)', muscle_group: 'ظهر', target_sets: 4, target_reps: '8–12' },
          { name: 'تجديف بالبار (Barbell Row)', muscle_group: 'ظهر', target_sets: 4, target_reps: '6–10' },
          { name: 'سحب أرضي ضيق (Cable Row)', muscle_group: 'ظهر', target_sets: 3, target_reps: '10–12' },
          { name: 'بايسبس بالبار', muscle_group: 'ذراعين', target_sets: 3, target_reps: '8–12' },
          { name: 'هامر كيرل بالدمبل', muscle_group: 'ذراعين', target_sets: 3, target_reps: '10–12' },
        ],
      },
      {
        name: 'Legs — رجلين وبطن',
        exercises: [
          { name: 'سكوات بالبار', muscle_group: 'رجلين', target_sets: 4, target_reps: '6–10' },
          { name: 'ليج برس (Leg Press)', muscle_group: 'رجلين', target_sets: 3, target_reps: '10–12' },
          { name: 'رومانيان ديدلفت', muscle_group: 'رجلين', target_sets: 3, target_reps: '8–12' },
          { name: 'رفرفة أمامي (Leg Extension)', muscle_group: 'رجلين', target_sets: 3, target_reps: '12–15' },
          { name: 'بلانك + كرانش بالكابل', muscle_group: 'بطن', target_sets: 3, target_reps: '45 ثانية' },
        ],
      },
    ],
  },
  {
    name: 'Upper / Lower (4 أيام)',
    days: [
      {
        name: 'Upper — الجزء العلوي',
        exercises: [
          { name: 'بنش برس بالدمبل', muscle_group: 'صدر', target_sets: 4, target_reps: '8–10' },
          { name: 'سحب عالي أمامي (Lat Pulldown)', muscle_group: 'ظهر', target_sets: 4, target_reps: '8–12' },
          { name: 'ضغط أكتاف بالدمبل', muscle_group: 'أكتاف', target_sets: 3, target_reps: '8–12' },
          { name: 'تجديف بالدمبل يد واحدة', muscle_group: 'ظهر', target_sets: 3, target_reps: '10–12' },
          { name: 'بايسبس + ترايسبس سوبرست', muscle_group: 'ذراعين', target_sets: 3, target_reps: '12' },
        ],
      },
      {
        name: 'Lower — الجزء السفلي',
        exercises: [
          { name: 'سكوات بالبار', muscle_group: 'رجلين', target_sets: 4, target_reps: '6–10' },
          { name: 'طعن بالدمبل (Lunges)', muscle_group: 'رجلين', target_sets: 3, target_reps: '10 لكل رجل' },
          { name: 'خلفي رجل (Leg Curl)', muscle_group: 'رجلين', target_sets: 3, target_reps: '10–12' },
          { name: 'سمانة واقف (Calf Raise)', muscle_group: 'رجلين', target_sets: 4, target_reps: '12–15' },
          { name: 'رفع أرجل للبطن', muscle_group: 'بطن', target_sets: 3, target_reps: '15' },
        ],
      },
    ],
  },
]

function rowToPlan(r: Record<string, string>): WorkoutPlanRecord {
  let days: WorkoutPlanDay[] = []
  try {
    days = JSON.parse(r.days_json || '[]') as WorkoutPlanDay[]
  } catch {
    days = []
  }
  return {
    id: r.id ?? '',
    member_code: r.member_code ?? '',
    name: r.name ?? '',
    days,
    is_active: String(r.is_active).toLowerCase() === 'true',
    created_at: r.created_at ?? '',
  }
}

export async function getMemberWorkoutPlans(memberCode: string): Promise<WorkoutPlanRecord[]> {
  const norm = memberCode.trim().toUpperCase()
  const rows = await readTab(PLAN_TAB)
  return rows
    .map(rowToPlan)
    .filter((p) => p.member_code.trim().toUpperCase() === norm)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function saveWorkoutPlan(input: {
  id?: string
  member_code: string
  name: string
  days: WorkoutPlanDay[]
  is_active?: boolean
}): Promise<WorkoutPlanRecord> {
  const norm = input.member_code.trim().toUpperCase()
  const rows = await readTab(PLAN_TAB)
  const record: WorkoutPlanRecord = {
    id: input.id || newId('wpl'),
    member_code: norm,
    name: input.name.trim() || 'خطة تمرين مخصصة',
    days: input.days,
    is_active: input.is_active !== false,
    created_at: new Date().toISOString(),
  }
  const asRow = {
    id: record.id,
    member_code: record.member_code,
    name: record.name,
    days_json: JSON.stringify(record.days),
    is_active: record.is_active ? 'true' : 'false',
    created_at: record.created_at,
  }
  const idx = rows.findIndex((r) => r.id === record.id)
  if (idx >= 0) {
    rows[idx] = asRow
    await writeTab(PLAN_TAB, rows)
  } else {
    await appendRow(PLAN_TAB, asRow)
  }
  return record
}

export async function getCustomExercises(memberCode: string): Promise<CustomExerciseRecord[]> {
  const norm = memberCode.trim().toUpperCase()
  const rows = await readTab(CUSTOM_EX_TAB)
  return rows
    .filter((r) => (r.member_code ?? '').trim().toUpperCase() === norm)
    .map((r) => ({
      id: r.id ?? '',
      member_code: r.member_code ?? '',
      name: r.name ?? '',
      muscle_group: (r.muscle_group as MuscleGroup) || 'صدر',
      created_at: r.created_at ?? '',
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function addCustomExercise(input: {
  member_code: string
  name: string
  muscle_group: MuscleGroup
}): Promise<CustomExerciseRecord> {
  const cleanName = input.name.trim()
  if (!cleanName) throw new Error('اسم التمرين مطلوب.')
  const record: CustomExerciseRecord = {
    id: newId('wce'),
    member_code: input.member_code.trim().toUpperCase(),
    name: cleanName,
    muscle_group: input.muscle_group,
    created_at: new Date().toISOString(),
  }
  await appendRow(CUSTOM_EX_TAB, {
    id: record.id,
    member_code: record.member_code,
    name: record.name,
    muscle_group: record.muscle_group,
    created_at: record.created_at,
  })
  return record
}

export async function getMemberWorkoutHistory(memberCode: string): Promise<{
  sessions: WorkoutSessionRecord[]
  prs: WorkoutPRRecord[]
}> {
  const norm = memberCode.trim().toUpperCase()
  const [sessionRows, exRows, setRows] = await Promise.all([
    readTab(SESSION_TAB),
    readTab(EXERCISE_TAB),
    readTab(SET_TAB),
  ])

  const memberSessions = sessionRows
    .filter((s) => (s.member_code ?? '').trim().toUpperCase() === norm)
    .sort((a, b) => (b.started_at ?? '').localeCompare(a.started_at ?? ''))

  const setsByEx = new Map<string, WorkoutSetRecord[]>()
  for (const r of setRows) {
    const item: WorkoutSetRecord = {
      id: r.id ?? '',
      exercise_id: r.exercise_id ?? '',
      set_number: Number(r.set_number) || 1,
      weight_kg: Number(r.weight_kg) || 0,
      reps: Number(r.reps) || 0,
      is_pr: String(r.is_pr).toLowerCase() === 'true',
      created_at: r.created_at ?? '',
    }
    const list = setsByEx.get(item.exercise_id) ?? []
    list.push(item)
    setsByEx.set(item.exercise_id, list)
  }

  const exBySession = new Map<string, WorkoutExerciseRecord[]>()
  for (const r of exRows) {
    const sets = (setsByEx.get(r.id ?? '') ?? []).sort((a, b) => a.set_number - b.set_number)
    const item: WorkoutExerciseRecord = {
      id: r.id ?? '',
      session_id: r.session_id ?? '',
      exercise_name: r.exercise_name ?? '',
      muscle_group: (r.muscle_group as MuscleGroup) || 'صدر',
      order_index: Number(r.order_index) || 0,
      sets,
    }
    const list = exBySession.get(item.session_id) ?? []
    list.push(item)
    exBySession.set(item.session_id, list)
  }

  const prMap = new Map<string, WorkoutPRRecord>()
  const sessions: WorkoutSessionRecord[] = memberSessions.map((s) => {
    const exercises = (exBySession.get(s.id ?? '') ?? []).sort(
      (a, b) => a.order_index - b.order_index,
    )
    let total_volume_kg = 0
    let pr_count = 0
    for (const ex of exercises) {
      for (const st of ex.sets) {
        total_volume_kg += st.weight_kg * st.reps
        if (st.is_pr) pr_count += 1
        const key = ex.exercise_name.trim().toLowerCase()
        const e1rm = estimate1RM(st.weight_kg, st.reps)
        const existing = prMap.get(key)
        if (!existing || e1rm > existing.estimated_1rm) {
          prMap.set(key, {
            exercise_name: ex.exercise_name,
            muscle_group: ex.muscle_group,
            best_weight_kg: st.weight_kg,
            best_reps: st.reps,
            estimated_1rm: e1rm,
            achieved_at: s.session_date || getCairoDateString(st.created_at),
          })
        }
      }
    }
    return {
      id: s.id ?? '',
      member_code: s.member_code ?? '',
      plan_id: s.plan_id ?? '',
      session_name: s.notes?.split('::')[0] || 'حصة تمرين',
      session_date: s.session_date || getCairoDateString(s.started_at),
      started_at: s.started_at ?? '',
      ended_at: s.ended_at ?? '',
      notes: s.notes?.includes('::') ? s.notes.split('::').slice(1).join('::') : '',
      exercises,
      total_volume_kg: Math.round(total_volume_kg),
      pr_count,
    }
  })

  const prs = Array.from(prMap.values()).sort((a, b) => b.estimated_1rm - a.estimated_1rm)
  return { sessions, prs }
}

export async function saveWorkoutSession(input: {
  member_code: string
  plan_id?: string
  session_name: string
  notes?: string
  exercises: WorkoutExerciseInput[]
}): Promise<WorkoutSessionRecord> {
  const norm = input.member_code.trim().toUpperCase()
  const { prs: existingPrs } = await getMemberWorkoutHistory(norm)
  const best1RmMap = new Map<string, number>()
  for (const pr of existingPrs) {
    best1RmMap.set(pr.exercise_name.trim().toLowerCase(), pr.estimated_1rm)
  }

  const nowIso = new Date().toISOString()
  const sessionDate = getCairoDateString(nowIso)
  const sessionId = newId('ws')
  const packedNotes = `${input.session_name.trim() || 'حصة تمرين'}::${(input.notes ?? '').trim()}`

  await appendRow(SESSION_TAB, {
    id: sessionId,
    member_code: norm,
    plan_id: input.plan_id ?? '',
    session_date: sessionDate,
    started_at: nowIso,
    ended_at: nowIso,
    notes: packedNotes,
  })

  const exercisesOut: WorkoutExerciseRecord[] = []
  let total_volume_kg = 0
  let pr_count = 0

  for (let i = 0; i < input.exercises.length; i++) {
    const exIn = input.exercises[i]
    const cleanSets = exIn.sets.filter((s) => s.weight_kg >= 0 && s.reps > 0)
    if (cleanSets.length === 0) continue

    const exId = newId('wex')
    await appendRow(EXERCISE_TAB, {
      id: exId,
      session_id: sessionId,
      exercise_name: exIn.exercise_name.trim(),
      muscle_group: exIn.muscle_group,
      order_index: String(i),
    })

    const key = exIn.exercise_name.trim().toLowerCase()
    let prevBest = best1RmMap.get(key) ?? 0
    const savedSets: WorkoutSetRecord[] = []

    for (let j = 0; j < cleanSets.length; j++) {
      const s = cleanSets[j]
      const e1rm = estimate1RM(s.weight_kg, s.reps)
      const is_pr = s.weight_kg > 0 && e1rm > prevBest
      if (is_pr) {
        prevBest = e1rm
        best1RmMap.set(key, e1rm)
        pr_count += 1
      }
      total_volume_kg += s.weight_kg * s.reps

      const setRec: WorkoutSetRecord = {
        id: newId('wst'),
        exercise_id: exId,
        set_number: j + 1,
        weight_kg: s.weight_kg,
        reps: s.reps,
        is_pr,
        created_at: nowIso,
      }
      await appendRow(SET_TAB, {
        id: setRec.id,
        exercise_id: setRec.exercise_id,
        set_number: String(setRec.set_number),
        weight_kg: String(setRec.weight_kg),
        reps: String(setRec.reps),
        is_pr: setRec.is_pr ? 'true' : 'false',
        created_at: setRec.created_at,
      })
      savedSets.push(setRec)
    }

    exercisesOut.push({
      id: exId,
      session_id: sessionId,
      exercise_name: exIn.exercise_name.trim(),
      muscle_group: exIn.muscle_group,
      order_index: i,
      sets: savedSets,
    })
  }

  return {
    id: sessionId,
    member_code: norm,
    plan_id: input.plan_id ?? '',
    session_name: input.session_name.trim() || 'حصة تمرين',
    session_date: sessionDate,
    started_at: nowIso,
    ended_at: nowIso,
    notes: (input.notes ?? '').trim(),
    exercises: exercisesOut,
    total_volume_kg: Math.round(total_volume_kg),
    pr_count,
  }
}

export async function getMemberStreakInfo(memberCode: string): Promise<MemberStreakInfo> {
  const norm = memberCode.trim().toUpperCase()
  const [mealRows, workoutData] = await Promise.all([
    readTab(SHEET_TABS.meal_logs),
    getMemberWorkoutHistory(norm),
  ])

  const memberMeals = mealRows.filter(
    (m) => (m.member_code ?? '').trim().toUpperCase() === norm && m.status === 'success',
  )

  const activeDays = new Set<string>()
  for (const m of memberMeals) {
    const d = getCairoDateString(m.created_at ?? '')
    if (d) activeDays.add(d)
  }
  for (const w of workoutData.sessions) {
    if (w.session_date) activeDays.add(w.session_date)
  }

  const today = getCairoDateString()
  let current_streak = 0
  let cursor = activeDays.has(today) ? today : addDaysYMD(today, -1)
  while (activeDays.has(cursor)) {
    current_streak += 1
    cursor = addDaysYMD(cursor, -1)
  }

  const sorted = Array.from(activeDays).sort()
  let longest_streak = 0
  let run = 0
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0 || addDaysYMD(sorted[i - 1], 1) === sorted[i]) {
      run += 1
    } else {
      run = 1
    }
    if (run > longest_streak) longest_streak = run
  }

  const total_meals = memberMeals.length
  const total_workouts = workoutData.sessions.length
  const total_prs = workoutData.prs.length

  const badges = [
    {
      id: 'first-step',
      title: 'بداية قوية',
      desc: 'أول وجبة مسجلة في StarkGym',
      unlocked: total_meals >= 1,
    },
    {
      id: 'streak-3',
      title: 'التزام 3 أيام',
      desc: 'حافظ على نشاطك 3 أيام متتالية',
      unlocked: longest_streak >= 3,
    },
    {
      id: 'streak-7',
      title: 'بطل الأسبوع',
      desc: '7 أيام التزام متتالية',
      unlocked: longest_streak >= 7,
    },
    {
      id: 'iron-diet',
      title: 'حديد + دايت',
      desc: 'سجّل تمرين ووجبة في رحلتك',
      unlocked: total_meals >= 1 && total_workouts >= 1,
    },
    {
      id: 'pr-hunter',
      title: 'كاسر الأرقام',
      desc: 'سجّل أول رقم قياسي (PR)',
      unlocked: total_prs >= 1,
    },
  ]

  return {
    current_streak,
    longest_streak,
    total_meals,
    total_workouts,
    total_prs,
    badges,
  }
}

export async function getAdminCoachInsights(): Promise<AdminCoachInsights> {
  const [memberRows, mealRows] = await Promise.all([
    readTab(SHEET_TABS.members),
    readTab(SHEET_TABS.meal_logs),
  ])

  const successMeals = mealRows.filter((m) => m.status === 'success' && Number(m.calories) > 0)
  const goalCounts = new Map<FitnessGoal, number>([
    ['تنشيف', 0],
    ['تضخيم', 0],
    ['ثبات', 0],
  ])
  for (const m of successMeals) {
    const g: FitnessGoal = m.goal === 'تضخيم' || m.goal === 'ثبات' ? m.goal : 'تنشيف'
    goalCounts.set(g, (goalCounts.get(g) ?? 0) + 1)
  }
  const totalGoal = Math.max(1, successMeals.length)
  const goal_breakdown = (['تنشيف', 'تضخيم', 'ثبات'] as const).map((goal) => {
    const count = goalCounts.get(goal) ?? 0
    return { goal, count, pct: Math.round((count / totalGoal) * 100) }
  })

  const nameMap = new Map<string, string>()
  for (const m of memberRows) {
    nameMap.set((m.code ?? '').trim().toUpperCase(), m.member_name ?? '')
  }

  const byMember = new Map<string, { count: number; calSum: number }>()
  const today = getCairoDateString()
  const activeTodaySet = new Set<string>()
  const weekStart = addDaysYMD(today, -6)
  const prevWeekStart = addDaysYMD(today, -13)
  let thisWeekSum = 0
  let thisWeekCount = 0
  let lastWeekSum = 0
  let lastWeekCount = 0

  for (const m of successMeals) {
    const code = (m.member_code ?? '').trim().toUpperCase()
    const cal = Number(m.calories) || 0
    const cur = byMember.get(code) ?? { count: 0, calSum: 0 }
    cur.count += 1
    cur.calSum += cal
    byMember.set(code, cur)

    const d = getCairoDateString(m.created_at ?? '')
    if (d === today) activeTodaySet.add(code)
    if (d >= weekStart && d <= today) {
      thisWeekSum += cal
      thisWeekCount += 1
    } else if (d >= prevWeekStart && d < weekStart) {
      lastWeekSum += cal
      lastWeekCount += 1
    }
  }

  const top_members = Array.from(byMember.entries())
    .map(([member_code, stat]) => ({
      member_code,
      member_name: nameMap.get(member_code) || member_code,
      meals_count: stat.count,
      avg_calories: Math.round(stat.calSum / Math.max(1, stat.count)),
    }))
    .sort((a, b) => b.meals_count - a.meals_count)
    .slice(0, 5)

  return {
    goal_breakdown,
    top_members,
    this_week_avg_cal: thisWeekCount > 0 ? Math.round(thisWeekSum / thisWeekCount) : 0,
    last_week_avg_cal: lastWeekCount > 0 ? Math.round(lastWeekSum / lastWeekCount) : 0,
    active_today_count: activeTodaySet.size,
  }
}
