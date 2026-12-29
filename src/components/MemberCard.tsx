import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { Award, BatteryCharging, Flame, ShieldCheck, Sparkles, Trophy } from 'lucide-react'
import { Logo } from './Logo'
import { Badge } from './ui/badge'
import { Tilt3DCard } from './ui/Tilt3DCard'
import { useLiteMode } from '@/lib/performance'
import { rpc } from '@/lib/supabase'
import type { Member } from '@/lib/members'
import type { MemberStreakInfo } from '@/lib/types'

interface MemberCardProps {
  member: Member
}

export function MemberCard({ member }: MemberCardProps) {
  const [qrUrl, setQrUrl] = useState<string>('')
  const [liteMode, setLiteMode] = useLiteMode()

  useEffect(() => {
    let active = true
    const payload = JSON.stringify({
      gym: 'StarkGym',
      code: member.code,
      name: member.member_name,
      end: member.subscription_end_date,
    })
    QRCode.toDataURL(payload, {
      margin: 1,
      width: 220,
      color: { dark: '#0b0a09', light: '#fcf7f0' },
    })
      .then((url) => {
        if (active) setQrUrl(url)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [member.code, member.member_name, member.subscription_end_date])

  const streakQuery = useQuery({
    queryKey: ['member-streak', member.code],
    queryFn: async () => {
      const res = await rpc<MemberStreakInfo>('get_member_streak_info', {
        member_code: member.code,
      })
      return res.data
    },
  })

  const streak = streakQuery.data

  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <h1 className="text-xl font-black text-text-primary sm:text-2xl">بطاقة العضوية والإنجازات</h1>
        <p className="text-xs text-text-muted">أظهر رمز QR عند استقبال الجيم · حرّك البطاقة لتأثير الإضاءة ثلاثية الأبعاد</p>
      </div>

      {/* Luxury 3D Metallic Digital Card */}
      <Tilt3DCard intensity={7} className="stark-member-metal rounded-3xl p-6">
        <div className="pointer-events-none absolute -inset-y-10 left-0 w-1/3 rotate-12 bg-gradient-to-r from-transparent via-white/10 to-transparent stark-card-sheen" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <Logo size="md" />
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                عضوية سارية
              </Badge>
            </div>

            <div>
              <div className="text-[11px] font-bold text-text-muted">اسم العضو</div>
              <div className="text-xl font-black text-text-primary">{member.member_name}</div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs">
              <div>
                <div className="text-[10px] text-text-muted">كود العضوية</div>
                <div className="font-mono text-base font-black tracking-[0.14em] text-brand-gold" dir="ltr">
                  {member.code}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-text-muted">الباقة</div>
                <div className="font-bold text-text-primary">{member.subscription_type}</div>
              </div>
              <div>
                <div className="text-[10px] text-text-muted">صالحة حتى</div>
                <div className="font-mono font-bold text-text-primary tabular-nums" dir="ltr">
                  {member.subscription_end_date}
                </div>
              </div>
            </div>
          </div>

          {/* Scannable QR Code */}
          <div className="mx-auto sm:mx-0 flex flex-col items-center gap-1.5">
            <div className="rounded-2xl bg-[#fcf7f0] p-2.5 shadow-xl">
              {qrUrl ? (
                <img src={qrUrl} alt={`QR ${member.code}`} className="h-28 w-28" />
              ) : (
                <div className="h-28 w-28 animate-pulse rounded-lg bg-neutral-300" />
              )}
            </div>
            <span className="text-[10px] font-bold text-text-secondary">مسح سريع عند الدخول</span>
          </div>
        </div>
      </Tilt3DCard>

      {/* Streak & Stats */}
      {streak && (
        <div className="grid grid-cols-3 gap-2.5">
          <div className="stark-card p-4 text-center">
            <Flame className="mx-auto h-5 w-5 text-brand-orange" />
            <div className="mt-1 text-2xl font-black stark-text-gradient tabular-nums">
              {streak.current_streak}
            </div>
            <div className="text-[11px] font-bold text-text-muted">أيام التزام متتالية</div>
          </div>
          <div className="stark-card p-4 text-center">
            <Trophy className="mx-auto h-5 w-5 text-brand-gold" />
            <div className="mt-1 text-2xl font-black text-text-primary tabular-nums">
              {streak.total_prs}
            </div>
            <div className="text-[11px] font-bold text-text-muted">أرقام قياسية PR</div>
          </div>
          <div className="stark-card p-4 text-center">
            <Sparkles className="mx-auto h-5 w-5 text-emerald-400" />
            <div className="mt-1 text-2xl font-black text-text-primary tabular-nums">
              {streak.total_meals + streak.total_workouts}
            </div>
            <div className="text-[11px] font-bold text-text-muted">إجمالي الأنشطة</div>
          </div>
        </div>
      )}

      {/* Achievement Badges */}
      {streak && (
        <div className="stark-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-text-primary">
            <Award className="h-4 w-4 text-brand-gold" />
            شارات الإنجاز والتحفيز
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {streak.badges.map((b) => (
              <div
                key={b.id}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-all ${
                  b.unlocked
                    ? 'border-brand-gold/40 bg-brand-orange/10'
                    : 'border-border-subtle bg-bg-base/50 opacity-55'
                }`}
              >
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    b.unlocked ? 'stark-gradient text-white shadow' : 'bg-bg-elevated text-text-muted'
                  }`}
                >
                  <Trophy className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-text-primary">{b.title}</div>
                  <div className="text-[11px] text-text-muted">{b.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Battery Saver / 3D Lite Mode Toggle */}
      <div className="stark-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BatteryCharging className="h-4 w-4 text-emerald-400" />
          <div>
            <div className="text-xs font-extrabold text-text-primary">وضع توفير البطارية (Lite Mode)</div>
            <div className="text-[11px] text-text-muted">
              يخفّف رسوميات الـ 3D تلقائيًا للأجهزة الضعيفة أو لتوفير البطارية.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLiteMode(!liteMode)}
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
            liteMode
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-bg-elevated text-text-secondary border border-border-subtle hover:text-text-primary'
          }`}
        >
          {liteMode ? 'مفعّل ✓' : 'إيقاف (3D كامل)'}
        </button>
      </div>
    </div>
  )
}
