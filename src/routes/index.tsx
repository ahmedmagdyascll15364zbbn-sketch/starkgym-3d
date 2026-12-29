import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { AccessGate } from '@/components/AccessGate'
import { MealAnalyzer } from '@/components/MealAnalyzer'
import { MemberHistory } from '@/components/MemberHistory'
import { DailyLog } from '@/components/DailyLog'
import { WeightTracker } from '@/components/WeightTracker'
import { WorkoutTracker } from '@/components/WorkoutTracker'
import { MemberCard } from '@/components/MemberCard'
import { Logo } from '@/components/Logo'
import { clearMemberToken, loadMemberToken, type Member } from '@/lib/members'
import { rpc } from '@/lib/supabase'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'StarkGym | التغذية والتمارين بالذكاء الاصطناعي' },
      {
        name: 'description',
        content:
          'أعضاء StarkGym يرفعون صورة الوجبة ويحصلون على السعرات والماكروز فورًا مع نظام تتبع تمارين متكامل.',
      },
      { property: 'og:title', content: 'StarkGym | التغذية والتمارين بالذكاء الاصطناعي' },
      {
        property: 'og:description',
        content: 'ارفع صورة وجبتك، سجّل تمرينك وأرقامك القياسية، وتابع تطورك في StarkGym 3D.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
})

type MemberView = 'analyze' | 'workout' | 'day' | 'weight' | 'history' | 'card'

function Index() {
  const [member, setMember] = useState<Member | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [view, setView] = useState<MemberView>('analyze')
  const [refreshKey, setRefreshKey] = useState('')
  const bumpRefresh = () => setRefreshKey(String(Date.now()))

  useEffect(() => {
    let active = true
    const token = loadMemberToken()
    if (!token) {
      setRestoring(false)
      return
    }
    rpc<Member | null>('restore_member_session', {}, token).then((res) => {
      if (!active) return
      if (res.data) setMember(res.data)
      else clearMemberToken()
      setRestoring(false)
    })
    return () => {
      active = false
    }
  }, [])

  const tabs: Array<{ id: MemberView; label: string }> = [
    { id: 'analyze', label: 'تحليل وجبة' },
    { id: 'workout', label: 'تماريني' },
    { id: 'day', label: 'سجل يومي' },
    { id: 'weight', label: 'وزني' },
    { id: 'history', label: 'السجل' },
    { id: 'card', label: 'بطاقتي' },
  ]

  function handleLogout() {
    clearMemberToken()
    setMember(null)
    setView('analyze')
  }

  return (
    <div dir="rtl" className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-bg-base/78 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Logo size="md" />
          {member ? (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 max-w-full">
              <div className="overflow-x-auto max-w-full">
                <nav
                  className="relative inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-bg-elevated/65 p-1 min-w-max"
                  aria-label="أقسام العضو"
                >
                  {tabs.map((t) => {
                    const isActive = view === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setView(t.id)}
                        className={`relative rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          isActive ? 'text-white' : 'text-text-muted hover:text-text-primary'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="member-nav-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="stark-gradient absolute inset-0 -z-10 rounded-full shadow-[0_4px_14px_rgba(255,92,43,0.42)]"
                          />
                        )}
                        {t.label}
                      </button>
                    )
                  })}
                </nav>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs font-bold text-text-muted transition-colors hover:text-brand-amber cursor-pointer"
              >
                خروج
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
        {restoring ? (
          <div className="stark-card p-10 text-center text-sm text-text-muted">
            جارٍ التحقق من الجلسة...
          </div>
        ) : member ? (
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {view === 'workout' ? (
                <WorkoutTracker member={member} onLogged={bumpRefresh} />
              ) : view === 'day' ? (
                <DailyLog member={member} refreshKey={refreshKey} />
              ) : view === 'weight' ? (
                <WeightTracker member={member} refreshKey={refreshKey} />
              ) : view === 'history' ? (
                <MemberHistory member={member} />
              ) : view === 'card' ? (
                <MemberCard member={member} />
              ) : (
                <MealAnalyzer member={member} onLogged={bumpRefresh} />
              )}
            </motion.div>
          </AnimatePresence>
        ) : (
          <AccessGate
            onSuccess={(m) => {
              setView('analyze')
              setMember(m)
            }}
          />
        )}
        <p className="mt-10 text-center text-xs text-text-muted">
          StarkGym © خدمة حصرية لأعضاء الجيم
        </p>
      </main>
    </div>
  )
}
