import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Camera,
  Clock,
  KeyRound,
  LineChart,
  Move3d,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Button } from './ui/button'
import { Input, Label } from './ui/input'
import { Logo } from './Logo'
import { Tilt3DCard } from './ui/Tilt3DCard'
import { Stark3DHeroScene } from './three/Stark3DHeroScene'
import { MAX_ATTEMPTS, getRateLimitStatus, verifyMemberAccess, type Member } from '@/lib/members'

interface AccessGateProps {
  onSuccess: (member: Member, token: string) => void
}

const PILLARS = [
  {
    icon: Camera,
    title: 'تحليل بالذكاء الاصطناعي',
    desc: 'صوّر طبقك وتعرف فورًا على السعرات والبروتين والكارب والدهون.',
  },
  {
    icon: Clock,
    title: 'دقة بتوقيت القاهرة',
    desc: 'متابعة يومية لمجموع وجباتك والمتبقي من هدفك لحظة بلحظة.',
  },
  {
    icon: LineChart,
    title: 'تطور الوزن والأرقام',
    desc: 'منحنى بياني تفاعلي يقيس نزولك أو زيادتك من أول تسجيل.',
  },
] as const

export function AccessGate({ onSuccess }: AccessGateProps) {
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [limit, setLimit] = useState(() => getRateLimitStatus())

  useEffect(() => {
    if (!limit.blocked) return
    const timer = window.setInterval(() => {
      setLimit(getRateLimitStatus())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [limit.blocked])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading || limit.blocked) return
    setError(null)
    setLoading(true)
    const result = await verifyMemberAccess(code)
    setLoading(false)
    setLimit(getRateLimitStatus())
    if (result.error || !result.session) {
      setError(result.error ?? 'تعذر التحقق من الكود.')
      return
    }
    onSuccess(result.session.member, result.session.token)
  }

  return (
    <div className="space-y-6">
      {/* Interactive 3D Hero Showcase */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="stark-card-elevated relative overflow-hidden"
      >
        {/* Subtle dark gym photography depth behind WebGL canvas */}
        <img
          src="/images/hero-gym.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.18] mix-blend-luminosity"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-bg-base/30 via-transparent to-bg-surface/95" />

        {/* Live WebGL 3D Olympic Dumbbell */}
        <div className="relative h-[265px] w-full sm:h-[310px]">
          <Stark3DHeroScene className="h-full w-full" />

          {/* Drag hint pill */}
          <div className="stark-glass-pill pointer-events-none absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold text-text-secondary">
            <Move3d className="h-3.5 w-3.5 text-brand-amber" />
            اسحب للتدوير 3D
          </div>

          {/* Floating telemetry pill */}
          <div className="stark-glass-pill pointer-events-none absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold text-emerald-300">
            <Sparkles className="h-3 w-3 text-brand-amber" />
            AI Nutrition Engine
          </div>
        </div>

        {/* Hero Typography inside bottom glass fade */}
        <div className="relative px-6 pb-6 pt-1 text-center sm:px-8 sm:pb-7">
          <Logo size="lg" className="mb-2.5 justify-center" />
          <h1 className="text-2xl font-black leading-snug text-text-primary sm:text-[1.9rem]">
            اعرف ما تأكله بما يناسب{' '}
            <span className="stark-text-gradient">هدف تمرينك</span>
          </h1>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-text-secondary">
            صوّر وجبتك واحصل فورًا على السعرات، الماكروز، ومقارنتها مع احتياجك اليومي في تجربة تفاعلية ثلاثية الأبعاد.
          </p>
        </div>
      </motion.div>

      {/* Tactile 3D Access Gate Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      >
        <Tilt3DCard intensity={3.5} className="stark-card p-6 sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="member-code-input">كود الاشتراك</Label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <Input
                  id="member-code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="مثال: STARK101"
                  dir="ltr"
                  autoComplete="off"
                  disabled={limit.blocked || loading}
                  className="pr-10 text-center font-mono text-base tracking-[0.14em] uppercase"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-900/60 bg-red-950/40 p-3.5 text-sm text-red-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {limit.blocked ? (
              <div className="rounded-xl border border-amber-800/60 bg-amber-950/35 p-3.5 text-center text-sm text-amber-200 tabular-nums">
                تم إيقاف المحاولات مؤقتًا لحماية الأكواد. أعد المحاولة خلال{' '}
                <strong>
                  {Math.floor(limit.retryAfterSeconds / 60)}:
                  {String(limit.retryAfterSeconds % 60).padStart(2, '0')}
                </strong>
              </div>
            ) : (
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading || !code.trim()}
              >
                {loading ? 'جارٍ التحقق من الاشتراك...' : 'دخول إلى حسابي'}
                {!loading && <ArrowLeft className="h-4 w-4" />}
              </Button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                حماية المحاولات: متبقٍ {limit.remainingAttempts} من {MAX_ATTEMPTS}
              </span>
              <Link
                to="/admin"
                className="font-bold text-text-secondary transition-colors hover:text-brand-amber"
              >
                دخول الإدارة
              </Link>
            </div>
          </form>

          {/* Subtle demo code quick fill */}
          <div className="mt-5 border-t border-border-subtle pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-text-muted">للمعاينة السريعة:</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { code: 'STARK101', label: 'أحمد (تنشيف)' },
                  { code: 'STARK103', label: 'عمر (تضخيم)' },
                ].map((demo) => (
                  <button
                    key={demo.code}
                    type="button"
                    onClick={() => setCode(demo.code)}
                    className="rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1 text-[11px] font-bold text-text-secondary transition-colors hover:border-brand-orange/50 hover:text-text-primary cursor-pointer"
                  >
                    <span className="font-mono text-brand-amber" dir="ltr">
                      {demo.code}
                    </span>{' '}
                    · {demo.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Tilt3DCard>
      </motion.div>

      {/* 3D Interactive Pillars */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {PILLARS.map((pillar, idx) => {
          const Icon = pillar.icon
          return (
            <motion.div
              key={pillar.title}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.18 + idx * 0.08 }}
            >
              <Tilt3DCard intensity={7} className="stark-card h-full p-4">
                <span className="stark-gradient-soft mb-2.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-brand-orange/25">
                  <Icon className="h-4 w-4 text-brand-amber" />
                </span>
                <h2 className="text-xs font-extrabold text-text-primary">{pillar.title}</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-text-muted">{pillar.desc}</p>
              </Tilt3DCard>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
