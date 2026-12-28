import { useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  FileClock,
  LogOut,
  Settings,
  Shield,
  Users,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Badge } from '@/components/ui/badge'
import { AdminLogin } from '@/components/admin/AdminLogin'
import { AnalyticsPanel } from '@/components/admin/AnalyticsPanel'
import { MembersPanel } from '@/components/admin/MembersPanel'
import { AlertsPanel } from '@/components/admin/AlertsPanel'
import { AuditPanel } from '@/components/admin/AuditPanel'
import { AdminsPanel } from '@/components/admin/AdminsPanel'
import { N8nStatusPanel } from '@/components/admin/N8nStatusPanel'
import { SettingsPanel } from '@/components/admin/SettingsPanel'
import { clearAdminToken, loadAdminToken, saveAdminToken } from '@/lib/members'
import { rpc } from '@/lib/supabase'
import { roleLabelAr } from '@/lib/utils'
import type { AdminSessionInfo, SafeAdmin } from '@/lib/types'

export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [
      { title: 'لوحة إدارة StarkGym' },
      { name: 'description', content: 'إدارة الأعضاء والتحليلات والتنبيهات والنسخ الاحتياطية واتصال n8n.' },
    ],
  }),
  component: AdminPage,
})

type AdminTab = 'analytics' | 'members' | 'alerts' | 'audit' | 'admins' | 'n8n' | 'settings'

function AdminPage() {
  const [token, setToken] = useState<string | null>(null)
  const [admin, setAdmin] = useState<SafeAdmin | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics')

  useEffect(() => {
    let active = true
    const stored = loadAdminToken()
    if (!stored) {
      setRestoring(false)
      return
    }
    rpc<SafeAdmin | null>('restore_admin_session', {}, stored).then((res) => {
      if (!active) return
      if (res.data) {
        setToken(stored)
        setAdmin(res.data)
      } else {
        clearAdminToken()
      }
      setRestoring(false)
    })
    return () => {
      active = false
    }
  }, [])

  function handleLoginSuccess(session: AdminSessionInfo) {
    saveAdminToken(session.token)
    setToken(session.token)
    setAdmin(session.admin)
    setActiveTab('analytics')
  }

  function handleLogout() {
    clearAdminToken()
    setToken(null)
    setAdmin(null)
  }

  if (restoring) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="stark-card px-8 py-6 text-sm text-text-muted">جارٍ التحقق من جلسة الإدارة...</div>
      </div>
    )
  }

  if (!admin || !token) {
    return (
      <div className="min-h-dvh px-4">
        <AdminLogin onSuccess={handleLoginSuccess} />
      </div>
    )
  }

  const canManageAdmins = admin.role === 'owner' || admin.role === 'full'

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'analytics', label: 'التحليلات', icon: BarChart3 },
    { id: 'members', label: 'الأعضاء', icon: Users },
    { id: 'alerts', label: 'التنبيهات والنسخ', icon: AlertTriangle },
    { id: 'audit', label: 'سجل التغييرات', icon: FileClock },
    ...(canManageAdmins ? [{ id: 'admins' as const, label: 'المشرفون', icon: Shield }] : []),
    { id: 'n8n', label: 'اتصال n8n', icon: Activity },
    { id: 'settings', label: 'الإعدادات', icon: Settings },
  ]

  return (
    <div dir="rtl" className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-bg-base/78 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Logo size="md" />
            <Badge variant="brand">لوحة الإدارة</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="hidden sm:flex items-center gap-2">
              <span className="font-bold text-text-primary">{admin.display_name}</span>
              <Badge variant={admin.role === 'owner' ? 'brand' : admin.role === 'full' ? 'success' : 'default'}>
                {roleLabelAr(admin.role)}
              </Badge>
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 font-bold text-text-secondary hover:text-text-primary transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              واجهة الأعضاء
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 font-bold text-red-300 hover:bg-red-950/50 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              خروج
            </button>
          </div>
        </div>

        {/* Sliding glass navigation pills */}
        <div className="mx-auto max-w-6xl overflow-x-auto px-4 pb-3">
          <nav className="relative inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-bg-elevated/60 p-1 min-w-max" aria-label="أقسام لوحة الإدارة">
            {tabs.map((t) => {
              const Icon = t.icon
              const active = activeTab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-white' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="stark-gradient absolute inset-0 -z-10 rounded-full shadow-[0_4px_14px_rgba(229,57,53,0.35)]"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === 'analytics' && <AnalyticsPanel token={token} />}
            {activeTab === 'members' && <MembersPanel token={token} role={admin.role} />}
            {activeTab === 'alerts' && <AlertsPanel token={token} role={admin.role} />}
            {activeTab === 'audit' && <AuditPanel token={token} />}
            {activeTab === 'admins' && canManageAdmins && (
              <AdminsPanel token={token} currentAdmin={admin} />
            )}
            {activeTab === 'n8n' && <N8nStatusPanel />}
            {activeTab === 'settings' && <SettingsPanel token={token} role={admin.role} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}
