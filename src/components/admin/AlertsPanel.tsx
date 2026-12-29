import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatCairoDateTimeAr } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import type { AdminRole, BackupEntry, DataQualityIssue, ExpiringMember } from '@/lib/types'

interface AlertsResponse {
  issues: DataQualityIssue[]
  expiring_7: ExpiringMember[]
  expiring_14: ExpiringMember[]
  expiring_30: ExpiringMember[]
  backups: BackupEntry[]
  auto_backup_created: boolean
}

interface AlertsPanelProps {
  token: string
  role: AdminRole
}

export function AlertsPanel({ token, role }: AlertsPanelProps) {
  const canEdit = role === 'owner' || role === 'full'
  const queryClient = useQueryClient()
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(7)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const query = useQuery({
    queryKey: ['admin-alerts'],
    queryFn: async () => {
      const res = await rpc<AlertsResponse>(
        'get_alerts_and_backups',
        { auto_backup: canEdit },
        token,
      )
      if (res.error || !res.data) throw new Error(res.error?.message ?? 'تعذر تحميل التنبيهات')
      return res.data
    },
  })

  async function handleManualBackup() {
    setBusy('backup')
    setMessage(null)
    const res = await rpc<BackupEntry>('create_manual_backup', {}, token)
    setBusy(null)
    if (res.error || !res.data) {
      setMessage({ type: 'err', text: res.error?.message ?? 'تعذر إنشاء النسخة الاحتياطية.' })
      return
    }
    setMessage({
      type: 'ok',
      text: `تم إنشاء نسخة احتياطية جديدة (${res.data.stamp}) وحفظ ${res.data.members_count} عضو و${res.data.meal_logs_count} تحليل.`,
    })
    queryClient.invalidateQueries({ queryKey: ['admin-alerts'] })
    queryClient.invalidateQueries({ queryKey: ['admin-audit'] })
  }

  async function handleRestore(stamp: string) {
    if (
      !window.confirm(
        `هل تريد استعادة النسخة "${stamp}"؟ سيتم إنشاء نسخة أمان للبيانات الحالية قبل الاستبدال.`,
      )
    ) {
      return
    }
    setBusy(stamp)
    setMessage(null)
    const res = await rpc<{ safety_backup: BackupEntry; restored: BackupEntry }>(
      'restore_backup',
      { stamp },
      token,
    )
    setBusy(null)
    if (res.error || !res.data) {
      setMessage({ type: 'err', text: res.error?.message ?? 'فشلت استعادة النسخة.' })
      return
    }
    setMessage({
      type: 'ok',
      text: `تمت استعادة النسخة ${stamp} بعد إنشاء نسخة أمان تلقائية (${res.data.safety_backup.stamp}).`,
    })
    queryClient.invalidateQueries()
  }

  const expiringList =
    windowDays === 7
      ? query.data?.expiring_7 ?? []
      : windowDays === 14
        ? query.data?.expiring_14 ?? []
        : query.data?.expiring_30 ?? []

  return (
    <div className="space-y-6 animate-fade-up">
      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold ${
            message.type === 'ok'
              ? 'border border-emerald-800/60 bg-emerald-950/35 text-emerald-300'
              : 'border border-red-900/60 bg-red-950/40 text-red-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Data Quality Checks */}
      <div className="stark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-extrabold text-text-primary">
              فحص سلامة بيانات صفحة members
            </h2>
          </div>
          <Badge variant={(query.data?.issues.length ?? 0) === 0 ? 'success' : 'warning'}>
            {query.data?.issues.length ?? 0} ملاحظة
          </Badge>
        </div>

        {query.isLoading ? (
          <p className="text-xs text-text-muted">جارٍ الفحص...</p>
        ) : (query.data?.issues.length ?? 0) === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-900/50 bg-emerald-950/25 p-3.5 text-xs font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            جميع صفوف الأعضاء سليمة ولا توجد أكواد مكررة أو تواريخ خاطئة.
          </div>
        ) : (
          <div className="space-y-2.5">
            {query.data!.issues.map((issue, idx) => (
              <div
                key={`${issue.member_id}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border-subtle bg-bg-base/65 p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={issue.severity === 'error' ? 'danger' : 'warning'}>
                      {issue.issue_type}
                    </Badge>
                    <span className="font-extrabold text-text-primary">{issue.member_name}</span>
                    <span className="font-mono text-[11px] text-text-muted" dir="ltr">
                      {issue.member_code}
                    </span>
                  </div>
                  <p className="text-text-secondary">{issue.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expiring Subscriptions */}
      <div className="stark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-brand-amber" />
            <h2 className="text-sm font-extrabold text-text-primary">اشتراكات تقترب من الانتهاء</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setWindowDays(d)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  windowDays === d
                    ? 'stark-gradient text-white'
                    : 'bg-bg-elevated text-text-muted hover:text-text-primary'
                }`}
              >
                {d} يوم
              </button>
            ))}
          </div>
        </div>

        {expiringList.length === 0 ? (
          <p className="py-4 text-center text-xs text-text-muted">
            لا توجد اشتراكات ستنتهي خلال {windowDays} يومًا.
          </p>
        ) : (
          <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-base/50">
            {expiringList.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-extrabold text-text-primary">{m.member_name}</div>
                  <div className="font-mono text-[11px] text-text-muted" dir="ltr">
                    {m.code} · {m.phone || 'بدون موبايل'} · ينتهي {m.subscription_end_date}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={m.days_remaining <= 5 ? 'danger' : 'warning'} className="tabular-nums">
                    متبقٍ {m.days_remaining} يوم
                  </Badge>
                  {m.phone && (() => {
                    const digits = m.phone.replace(/\D/g, '')
                    const intl = digits.startsWith('20') ? digits : digits.startsWith('0') ? `2${digits}` : `20${digits}`
                    const text = encodeURIComponent(
                      `أهلًا ${m.member_name} 👋\nتذكير ودي من StarkGym: اشتراكك (${m.code}) متبقٍ عليه ${m.days_remaining} يوم (ينتهي في ${m.subscription_end_date}).\nيشرفنا تجديدك للاستمرار في متابعة تمرينك وتغذيتك 💪🔥`,
                    )
                    return (
                      <a
                        href={`https://wa.me/${intl}?text=${text}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                        title="إرسال تذكير واتساب"
                      >
                        تذكير واتساب
                      </a>
                    )
                  })()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Backups & Restore */}
      <div className="stark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <DatabaseBackup className="h-4 w-4 text-brand-orange" />
            <div>
              <h2 className="text-sm font-extrabold text-text-primary">النسخ الاحتياطية والاستعادة</h2>
              <p className="text-[11px] text-text-muted">
                يُحفظ آخر 10 نسخ كصفحات داخل الشيت: <code dir="ltr">bk_&lt;stamp&gt;_members</code> و{' '}
                <code dir="ltr">bk_&lt;stamp&gt;_meal_logs</code>
              </p>
            </div>
          </div>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={handleManualBackup}
              disabled={busy === 'backup'}
            >
              <Archive className="h-3.5 w-3.5" />
              {busy === 'backup' ? 'جارٍ الحفظ...' : 'نسخة احتياطية فورية'}
            </Button>
          )}
        </div>

        {(query.data?.backups.length ?? 0) === 0 ? (
          <p className="py-4 text-center text-xs text-text-muted">لا توجد نسخ احتياطية محفوظة بعد.</p>
        ) : (
          <div className="space-y-2.5">
            {query.data!.backups.map((bk) => (
              <div
                key={bk.stamp}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-base/60 p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-text-primary">{bk.label}</span>
                    <Badge variant={bk.auto ? 'default' : 'brand'}>
                      {bk.auto ? 'تلقائية' : 'يدوية'}
                    </Badge>
                  </div>
                  <div className="font-mono text-[11px] text-text-muted" dir="ltr">
                    {bk.stamp} · {bk.members_count} members · {bk.meal_logs_count} meal_logs
                  </div>
                  <div className="text-[11px] text-text-muted">
                    {formatCairoDateTimeAr(bk.created_at)}
                  </div>
                </div>
                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy === bk.stamp}
                    onClick={() => handleRestore(bk.stamp)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {busy === bk.stamp ? 'جارٍ الاستعادة...' : 'استعادة'}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
