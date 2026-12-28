import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Logo } from '@/components/Logo'
import { Tilt3DCard } from '@/components/ui/Tilt3DCard'
import { Stark3DHeroScene } from '@/components/three/Stark3DHeroScene'
import { rpc } from '@/lib/supabase'
import type { AdminSessionInfo } from '@/lib/types'

interface AdminLoginProps {
  onSuccess: (session: AdminSessionInfo) => void
}

export function AdminLogin({ onSuccess }: AdminLoginProps) {
  const [username, setUsername] = useState('')
  const [passcode, setPasscode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!passcode.trim() || loading) return
    setLoading(true)
    setError(null)
    const res = await rpc<AdminSessionInfo>('login_admin', {
      passcode: passcode.trim(),
      username: username.trim() || undefined,
    })
    setLoading(false)
    if (res.error || !res.data) {
      setError(res.error?.message ?? 'كود الدخول غير صحيح.')
      return
    }
    onSuccess(res.data)
  }

  return (
    <div className="mx-auto max-w-md py-6 sm:py-12 animate-fade-up space-y-5">
      <div className="text-center space-y-2">
        <div className="mx-auto h-40 w-full max-w-xs">
          <Stark3DHeroScene compact className="h-full w-full" />
        </div>
        <Logo size="lg" className="justify-center" />
        <h1 className="text-2xl font-black text-text-primary">لوحة إدارة StarkGym</h1>
        <p className="text-sm text-text-muted">دخول محمي بتشفير bcrypt مع صلاحيات المالك والمشرفين.</p>
      </div>

      <Tilt3DCard intensity={4} className="stark-card-elevated p-6 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="admin-username">اسم المستخدم (اختياري)</Label>
            <Input
              id="admin-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="owner / coach / viewer"
              dir="ltr"
              className="font-mono"
            />
          </div>
          <div>
            <Label htmlFor="admin-passcode">كود دخول الإدارة</Label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <Input
                id="admin-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="أدخل كود الدخول..."
                dir="ltr"
                className="pr-10"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-900/60 bg-red-950/40 p-3 text-xs font-bold text-red-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={loading || !passcode.trim()}>
            <ShieldCheck className="h-4 w-4" />
            {loading ? 'جارٍ التحقق...' : 'دخول لوحة الإدارة'}
          </Button>
        </form>

        <div className="border-t border-border-subtle pt-4 space-y-2">
          <div className="text-[11px] text-text-muted">أكواد المعاينة السريعة:</div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { u: 'owner', p: 'owner123', label: 'المالك' },
              { u: 'coach', p: 'coach123', label: 'صلاحية كاملة' },
              { u: 'viewer', p: 'view123', label: 'قراءة فقط' },
            ].map((demo) => (
              <button
                key={demo.u}
                type="button"
                onClick={() => {
                  setUsername(demo.u)
                  setPasscode(demo.p)
                }}
                className="rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1 text-[11px] font-bold text-text-secondary transition-colors hover:border-brand-orange/50 hover:text-text-primary cursor-pointer"
              >
                {demo.label} (<span className="font-mono text-brand-amber">{demo.p}</span>)
              </button>
            ))}
          </div>
        </div>
      </Tilt3DCard>

      <div className="text-center">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-text-muted transition-colors hover:text-text-primary"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          العودة لواجهة الأعضاء
        </Link>
      </div>
    </div>
  )
}
