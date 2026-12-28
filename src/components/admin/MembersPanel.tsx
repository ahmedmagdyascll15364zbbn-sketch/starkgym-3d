import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label, SelectField } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { addDaysYMD, getCairoDateString, isSubscriptionCurrentCairo } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import type { AdminRole, MemberRecord, SubscriptionType } from '@/lib/types'

interface MembersPanelProps {
  token: string
  role: AdminRole
}

const emptyForm = () => {
  const today = getCairoDateString()
  return {
    id: '' as string,
    code: '',
    member_name: '',
    phone: '',
    subscription_start_date: today,
    subscription_end_date: addDaysYMD(today, 30),
    subscription_type: 'شهر' as SubscriptionType,
    is_active: true,
  }
}

export function MembersPanel({ token, role }: MembersPanelProps) {
  const canEdit = role === 'owner' || role === 'full'
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const query = useQuery({
    queryKey: ['admin-members'],
    queryFn: async () => {
      const res = await rpc<MemberRecord[]>('list_members', {}, token)
      if (res.error || !res.data) throw new Error(res.error?.message ?? 'تعذر تحميل الأعضاء')
      return res.data
    },
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = query.data ?? []
    if (!q) return list
    return list.filter(
      (m) =>
        m.member_name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q),
    )
  }, [query.data, search])

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['admin-members'] })
    queryClient.invalidateQueries({ queryKey: ['admin-analytics'] })
    queryClient.invalidateQueries({ queryKey: ['admin-alerts'] })
    queryClient.invalidateQueries({ queryKey: ['admin-audit'] })
  }

  function openNew() {
    setForm(emptyForm())
    setFeedback(null)
    setDialogOpen(true)
  }

  function openEdit(m: MemberRecord) {
    setForm({
      id: m.id,
      code: m.code,
      member_name: m.member_name,
      phone: m.phone,
      subscription_start_date: m.subscription_start_date,
      subscription_end_date: m.subscription_end_date,
      subscription_type: m.subscription_type,
      is_active: m.is_active,
    })
    setFeedback(null)
    setDialogOpen(true)
  }

  function applyDurationPreset(type: SubscriptionType) {
    const days = type === 'سنة' ? 365 : type === '3 شهور' ? 90 : 30
    setForm((f) => ({
      ...f,
      subscription_type: type,
      subscription_end_date: addDaysYMD(f.subscription_start_date || getCairoDateString(), days),
    }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFeedback(null)
    const res = await rpc<MemberRecord>(
      'upsert_member',
      {
        id: form.id || undefined,
        code: form.code,
        member_name: form.member_name,
        phone: form.phone,
        subscription_start_date: form.subscription_start_date,
        subscription_end_date: form.subscription_end_date,
        subscription_type: form.subscription_type,
        is_active: form.is_active,
      },
      token,
    )
    setBusy(false)
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    setDialogOpen(false)
    invalidateAll()
  }

  async function handleRenew(id: string, type: SubscriptionType) {
    setFeedback(null)
    const res = await rpc<MemberRecord>(
      'renew_member_subscription',
      { member_id: id, subscription_type: type },
      token,
    )
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    setFeedback({ type: 'ok', text: `تم تجديد اشتراك ${res.data?.member_name ?? ''} (${type}).` })
    invalidateAll()
  }

  async function handleToggle(id: string) {
    const res = await rpc<MemberRecord>('toggle_member_active', { member_id: id }, token)
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    invalidateAll()
  }

  async function handleDelete(m: MemberRecord) {
    if (!window.confirm(`هل تريد حذف العضو "${m.member_name}" (${m.code}) نهائيًا؟`)) return
    const res = await rpc('delete_member', { member_id: m.id }, token)
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    setFeedback({ type: 'ok', text: `تم حذف العضو ${m.member_name} وتوثيق العملية في سجل التغييرات.` })
    invalidateAll()
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الكود أو الموبايل..."
            className="pr-10"
          />
        </div>
        {canEdit && (
          <Button type="button" onClick={openNew}>
            <Plus className="h-4 w-4" />
            إضافة عضو
          </Button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold ${
            feedback.type === 'ok'
              ? 'border border-emerald-800/60 bg-emerald-950/35 text-emerald-300'
              : 'border border-red-900/60 bg-red-950/40 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="stark-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-right text-xs">
            <thead className="bg-bg-elevated text-text-secondary">
              <tr>
                <th className="px-4 py-3 font-extrabold">العضو</th>
                <th className="px-4 py-3 font-extrabold">الموبايل</th>
                <th className="px-4 py-3 font-extrabold">الباقة</th>
                <th className="px-4 py-3 font-extrabold">الفترة</th>
                <th className="px-4 py-3 font-extrabold">الحالة</th>
                {canEdit && <th className="px-4 py-3 font-extrabold">إجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle bg-bg-base/40">
              {query.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-muted">
                    جارٍ التحميل...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-muted">
                    لا توجد نتائج مطابقة.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const activeNow =
                    m.is_active &&
                    isSubscriptionCurrentCairo(m.subscription_start_date, m.subscription_end_date)
                  return (
                    <tr key={m.id} className="hover:bg-bg-elevated/60 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-text-primary">{m.member_name}</div>
                        <div className="font-mono text-[11px] text-brand-amber" dir="ltr">
                          {m.code}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-text-secondary" dir="ltr">
                        {m.phone || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="default">{m.subscription_type}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-text-muted tabular-nums" dir="ltr">
                        {m.subscription_start_date} → {m.subscription_end_date}
                      </td>
                      <td className="px-4 py-3">
                        {activeNow ? (
                          <Badge variant="success">ساري</Badge>
                        ) : !m.is_active ? (
                          <Badge variant="danger">موقوف</Badge>
                        ) : (
                          <Badge variant="warning">منتهي / غير صالح</Badge>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRenew(m.id, 'شهر')}
                              className="rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1 text-[10px] font-bold text-text-secondary hover:border-brand-orange/50 hover:text-brand-amber cursor-pointer"
                              title="تجديد شهر"
                            >
                              +شهر
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRenew(m.id, '3 شهور')}
                              className="rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1 text-[10px] font-bold text-text-secondary hover:border-brand-orange/50 hover:text-brand-amber cursor-pointer"
                              title="تجديد 3 شهور"
                            >
                              +3م
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRenew(m.id, 'سنة')}
                              className="rounded-lg border border-border-subtle bg-bg-elevated px-2 py-1 text-[10px] font-bold text-text-secondary hover:border-brand-orange/50 hover:text-brand-amber cursor-pointer"
                              title="تجديد سنة"
                            >
                              +سنة
                            </button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => handleToggle(m.id)}
                              title={m.is_active ? 'إيقاف الاشتراك' : 'تفعيل الاشتراك'}
                            >
                              <Power className={`h-3.5 w-3.5 ${m.is_active ? 'text-emerald-400' : 'text-red-400'}`} />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => openEdit(m)}
                              title="تعديل"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => handleDelete(m)}
                              title="حذف"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-400" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogTitle>{form.id ? 'تعديل بيانات العضو' : 'إضافة عضو جديد'}</DialogTitle>
          <DialogDescription>
            يُحفظ كل تعديل تلقائيًا في سجل التغييرات باسم المشرف ودوره.
          </DialogDescription>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="m-code">كود الاشتراك</Label>
                <Input
                  id="m-code"
                  required
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  placeholder="STARK110"
                  dir="ltr"
                  className="font-mono uppercase"
                />
              </div>
              <div>
                <Label htmlFor="m-name">اسم العضو</Label>
                <Input
                  id="m-name"
                  required
                  value={form.member_name}
                  onChange={(e) => setForm((f) => ({ ...f, member_name: e.target.value }))}
                  placeholder="الاسم الثلاثي"
                />
              </div>
              <div>
                <Label htmlFor="m-phone">رقم الموبايل</Label>
                <Input
                  id="m-phone"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="010..."
                  dir="ltr"
                  className="font-mono"
                />
              </div>
              <div>
                <Label htmlFor="m-type">نوع الاشتراك</Label>
                <SelectField
                  id="m-type"
                  value={form.subscription_type}
                  onChange={(e) => applyDurationPreset(e.target.value as SubscriptionType)}
                >
                  <option value="شهر">شهر</option>
                  <option value="3 شهور">3 شهور</option>
                  <option value="سنة">سنة</option>
                </SelectField>
              </div>
              <div>
                <Label htmlFor="m-start">تاريخ البداية</Label>
                <Input
                  id="m-start"
                  type="date"
                  required
                  value={form.subscription_start_date}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, subscription_start_date: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label htmlFor="m-end">تاريخ النهاية</Label>
                <Input
                  id="m-end"
                  type="date"
                  required
                  value={form.subscription_end_date}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, subscription_end_date: e.target.value }))
                  }
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm font-bold text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="h-4 w-4 accent-orange-500"
              />
              الاشتراك نشط ومفعّل
            </label>

            {feedback?.type === 'err' && (
              <div className="rounded-xl border border-red-900/60 bg-red-950/40 p-3 text-xs text-red-200">
                {feedback.text}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                {busy ? 'جارٍ الحفظ...' : form.id ? 'حفظ التعديلات' : 'إضافة العضو'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
