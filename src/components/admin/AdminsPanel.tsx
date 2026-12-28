import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Shield, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label, SelectField } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatCairoDateTimeAr } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { roleLabelAr } from '@/lib/utils'
import type { AdminRole, SafeAdmin } from '@/lib/types'

interface AdminsPanelProps {
  token: string
  currentAdmin: SafeAdmin
}

export function AdminsPanel({ token, currentAdmin }: AdminsPanelProps) {
  const queryClient = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [form, setForm] = useState<{
    id?: string
    username: string
    display_name: string
    role: AdminRole
    is_active: boolean
    passcode: string
  }>({
    username: '',
    display_name: '',
    role: 'full',
    is_active: true,
    passcode: '',
  })

  const query = useQuery({
    queryKey: ['admin-list'],
    queryFn: async () => {
      const res = await rpc<SafeAdmin[]>('list_admins', {}, token)
      if (res.error || !res.data) throw new Error(res.error?.message ?? 'تعذر تحميل المشرفين')
      return res.data
    },
  })

  function openNew() {
    setForm({ username: '', display_name: '', role: 'full', is_active: true, passcode: '' })
    setFeedback(null)
    setDialogOpen(true)
  }

  function openEdit(a: SafeAdmin) {
    setForm({
      id: a.id,
      username: a.username,
      display_name: a.display_name,
      role: a.role,
      is_active: a.is_active,
      passcode: '',
    })
    setFeedback(null)
    setDialogOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFeedback(null)
    const res = await rpc<SafeAdmin>(
      'upsert_admin',
      {
        id: form.id,
        username: form.username,
        display_name: form.display_name,
        role: form.role,
        is_active: form.is_active,
        passcode: form.passcode || undefined,
      },
      token,
    )
    setBusy(false)
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    setDialogOpen(false)
    queryClient.invalidateQueries({ queryKey: ['admin-list'] })
    queryClient.invalidateQueries({ queryKey: ['admin-audit'] })
  }

  async function handleDelete(a: SafeAdmin) {
    if (!window.confirm(`هل تريد حذف المشرف "${a.display_name}"؟`)) return
    const res = await rpc('delete_admin', { admin_id: a.id }, token)
    if (res.error) {
      setFeedback({ type: 'err', text: res.error.message })
      return
    }
    setFeedback({ type: 'ok', text: `تم حذف المشرف ${a.display_name}.` })
    queryClient.invalidateQueries({ queryKey: ['admin-list'] })
    queryClient.invalidateQueries({ queryKey: ['admin-audit'] })
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-brand-amber" />
          <h2 className="text-sm font-extrabold text-text-primary">إدارة المشرفين والصلاحيات</h2>
        </div>
        <Button type="button" onClick={openNew}>
          <Plus className="h-4 w-4" />
          إضافة مشرف
        </Button>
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

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {(query.data ?? []).map((adm) => (
          <div key={adm.id} className="stark-card p-4 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-text-primary">{adm.display_name}</span>
                <Badge variant={adm.role === 'owner' ? 'brand' : adm.role === 'full' ? 'success' : 'default'}>
                  {roleLabelAr(adm.role)}
                </Badge>
                {!adm.is_active && <Badge variant="danger">موقوف</Badge>}
              </div>
              <div className="font-mono text-xs text-text-muted" dir="ltr">
                @{adm.username}
              </div>
              <div className="text-[11px] text-text-muted">
                أُضيف: {formatCairoDateTimeAr(adm.created_at)}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={adm.role === 'owner' && currentAdmin.role !== 'owner'}
                onClick={() => openEdit(adm)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              {adm.role !== 'owner' && adm.id !== currentAdmin.id && (
                <Button type="button" size="icon" variant="ghost" onClick={() => handleDelete(adm)}>
                  <Trash2 className="h-3.5 w-3.5 text-red-400" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogTitle>{form.id ? 'تعديل حساب المشرف' : 'إضافة مشرف جديد'}</DialogTitle>
          <DialogDescription>يتم تشفير كود الدخول تلقائيًا باستخدام bcrypt قبل الحفظ.</DialogDescription>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="a-user">اسم المستخدم</Label>
                <Input
                  id="a-user"
                  required
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  dir="ltr"
                  className="font-mono"
                />
              </div>
              <div>
                <Label htmlFor="a-name">الاسم الظاهر</Label>
                <Input
                  id="a-name"
                  required
                  value={form.display_name}
                  onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
                />
              </div>
              <div>
                <Label htmlFor="a-role">الصلاحية</Label>
                <SelectField
                  id="a-role"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as AdminRole }))}
                >
                  {currentAdmin.role === 'owner' && <option value="owner">المالك (owner)</option>}
                  <option value="full">صلاحية كاملة (full)</option>
                  <option value="readonly">قراءة فقط (readonly)</option>
                </SelectField>
              </div>
              <div>
                <Label htmlFor="a-pass">
                  كود الدخول {form.id ? '(اختياري للتغيير)' : '(6 أحرف على الأقل)'}
                </Label>
                <Input
                  id="a-pass"
                  type="password"
                  required={!form.id}
                  minLength={form.passcode ? 6 : undefined}
                  value={form.passcode}
                  onChange={(e) => setForm((f) => ({ ...f, passcode: e.target.value }))}
                  dir="ltr"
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
              الحساب نشط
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
                {busy ? 'جارٍ الحفظ...' : 'حفظ المشرف'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
