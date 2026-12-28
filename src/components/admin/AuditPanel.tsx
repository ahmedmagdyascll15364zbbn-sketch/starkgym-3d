import { useQuery } from '@tanstack/react-query'
import { FileClock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatCairoDateTimeAr } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { roleLabelAr } from '@/lib/utils'
import type { AuditLogRecord } from '@/lib/types'

interface AuditPanelProps {
  token: string
}

export function AuditPanel({ token }: AuditPanelProps) {
  const query = useQuery({
    queryKey: ['admin-audit'],
    queryFn: async () => {
      const res = await rpc<AuditLogRecord[]>('list_audit_logs', { limit: 300 }, token)
      if (res.error || !res.data) throw new Error(res.error?.message ?? 'تعذر تحميل سجل التغييرات')
      return res.data
    },
  })

  return (
    <div className="space-y-4 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileClock className="h-4 w-4 text-brand-amber" />
          <h2 className="text-sm font-extrabold text-text-primary">
            سجل التغييرات (آخر 300 عملية)
          </h2>
        </div>
        <Badge variant="default">{query.data?.length ?? 0} سجل</Badge>
      </div>

      {query.isLoading ? (
        <div className="stark-card p-8 text-center text-sm text-text-muted">جارٍ التحميل...</div>
      ) : (query.data?.length ?? 0) === 0 ? (
        <div className="stark-card p-8 text-center text-sm text-text-muted">لا توجد تغييرات مسجلة بعد.</div>
      ) : (
        <div className="space-y-3">
          {query.data!.map((item) => (
            <div key={item.id} className="stark-card p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="brand">{item.action}</Badge>
                  <span className="font-extrabold text-text-primary">{item.admin_name}</span>
                  <Badge variant="default">{roleLabelAr(item.admin_role)}</Badge>
                  {item.member_code && item.member_code !== '-' && (
                    <span className="font-mono text-[11px] text-brand-amber" dir="ltr">
                      {item.member_code}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-text-muted">
                  {formatCairoDateTimeAr(item.created_at)}
                </span>
              </div>

              {item.details.summary && (
                <p className="text-text-secondary font-medium">{item.details.summary}</p>
              )}

              {(item.details.before || item.details.after) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-border-subtle bg-bg-base/70 p-2.5">
                    <div className="mb-1 text-[10px] font-bold text-text-muted">قبل</div>
                    <pre className="whitespace-pre-wrap break-all font-mono text-[10px] text-text-secondary" dir="ltr">
                      {item.details.before ? JSON.stringify(item.details.before, null, 2) : '—'}
                    </pre>
                  </div>
                  <div className="rounded-lg border border-emerald-900/40 bg-emerald-950/15 p-2.5">
                    <div className="mb-1 text-[10px] font-bold text-emerald-300">بعد</div>
                    <pre className="whitespace-pre-wrap break-all font-mono text-[10px] text-emerald-200" dir="ltr">
                      {item.details.after ? JSON.stringify(item.details.after, null, 2) : '—'}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
