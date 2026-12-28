import { useState } from 'react'
import { Dumbbell, KeyRound, CheckCircle2, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { rpc } from '@/lib/supabase'
import type { AdminRole } from '@/lib/types'

interface SettingsPanelProps {
  token: string
  role: AdminRole
}

export function SettingsPanel({ token, role }: SettingsPanelProps) {
  const [currentPass, setCurrentPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [workoutResult, setWorkoutResult] = useState<string | null>(null)

  async function handleChangePasscode(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    if (newPass.trim().length < 6) {
      setMessage({ type: 'err', text: 'كود الدخول الجديد يجب أن لا يقل عن 6 أحرف.' })
      return
    }
    if (newPass !== confirmPass) {
      setMessage({ type: 'err', text: 'تأكيد كود الدخول غير مطابق.' })
      return
    }
    setBusy(true)
    const res = await rpc(
      'change_own_passcode',
      { current_passcode: currentPass, new_passcode: newPass },
      token,
    )
    setBusy(false)
    if (res.error) {
      setMessage({ type: 'err', text: res.error.message })
      return
    }
    setCurrentPass('')
    setNewPass('')
    setConfirmPass('')
    setMessage({ type: 'ok', text: 'تم تحديث كود الدخول بنجاح وتشفيره بـ bcrypt.' })
  }

  async function handleEnsureWorkoutTabs() {
    setWorkoutResult(null)
    const res = await rpc<{ created: string[]; existing: string[] }>('ensure_workout_tabs', {}, token)
    if (res.error || !res.data) {
      setWorkoutResult(`خطأ: ${res.error?.message ?? 'تعذر تهيئة صفحات التمارين.'}`)
      return
    }
    setWorkoutResult(
      `تمت تهيئة الصفحات (${res.data.created.length} جديدة، ${res.data.existing.length} موجودة مسبقًا): workout_plans, workout_sessions, workout_exercises, workout_sets, workout_custom_exercises`,
    )
  }

  return (
    <div className="mx-auto space-y-5 animate-fade-up max-w-xl">
      <div className="stark-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-brand-amber" />
          <h2 className="text-sm font-extrabold text-text-primary">تغيير كود الدخول الخاص بك</h2>
        </div>

        <form onSubmit={handleChangePasscode} className="space-y-4">
          <div>
            <Label htmlFor="cur-pass">كود الدخول الحالي</Label>
            <Input
              id="cur-pass"
              type="password"
              required
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              dir="ltr"
            />
          </div>
          <div>
            <Label htmlFor="new-pass">كود الدخول الجديد (6 أحرف على الأقل)</Label>
            <Input
              id="new-pass"
              type="password"
              required
              minLength={6}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              dir="ltr"
            />
          </div>
          <div>
            <Label htmlFor="cnf-pass">تأكيد كود الدخول الجديد</Label>
            <Input
              id="cnf-pass"
              type="password"
              required
              minLength={6}
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              dir="ltr"
            />
          </div>

          {message && (
            <div
              className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                message.type === 'ok'
                  ? 'border border-emerald-800/60 bg-emerald-950/35 text-emerald-300'
                  : 'border border-red-900/60 bg-red-950/40 text-red-200'
              }`}
            >
              {message.type === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ التحديث...' : 'تحديث كود الدخول'}
          </Button>
        </form>
      </div>

      {/* Workout tracking prep box */}
      {(role === 'owner' || role === 'full') && (
        <div className="stark-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-brand-orange" />
            <h2 className="text-sm font-extrabold text-text-primary">
              تهيئة صفحات نظام التمارين (قيد التجهيز)
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-text-muted">
            تُنشئ الدالة <code dir="ltr">ensureWorkoutTabs()</code> الصفحات الخمس المعرّفة في{' '}
            <code dir="ltr">src/lib/sheets.server.ts</code> تمهيدًا لإطلاق ميزة تتبع التمارين والأرقام القياسية.
          </p>
          <Button type="button" size="sm" variant="secondary" onClick={handleEnsureWorkoutTabs}>
            تهيئة صفحات التمارين الآن
          </Button>
          {workoutResult && (
            <p className="rounded-xl border border-border-subtle bg-bg-base/70 p-3 text-xs text-text-secondary">
              {workoutResult}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
