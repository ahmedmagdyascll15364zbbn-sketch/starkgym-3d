import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, Server, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { checkN8nConnection } from '@/lib/meal.functions'
import { formatCairoDateTimeAr } from '@/lib/cairo-time'

export function N8nStatusPanel() {
  const query = useQuery({
    queryKey: ['n8n-status'],
    queryFn: () => checkN8nConnection(),
  })

  const status = query.data

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="stark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-brand-amber" />
            <div>
              <h2 className="text-sm font-extrabold text-text-primary">حالة اتصال n8n Webhook</h2>
              <p className="text-[11px] text-text-muted">
                فحص مباشر عبر طلب <code dir="ltr">GET</code> دون تشغيل الـ workflow.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />
            إعادة الفحص الآن
          </Button>
        </div>

        {status && (
          <div className="space-y-3">
            <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3.5">
              <div className="text-[11px] font-bold text-text-muted mb-1">الرابط المفحوص</div>
              <div className="font-mono text-xs text-text-primary break-all" dir="ltr">
                {status.webhook_url}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3.5">
                <div className="text-[11px] text-text-muted">حالة الـ Webhook</div>
                <div className="mt-1.5">
                  {status.active ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      مفعّل ومستجيب
                    </Badge>
                  ) : status.reachable ? (
                    <Badge variant="warning">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      مستجيب بحالة خطأ
                    </Badge>
                  ) : (
                    <Badge variant="danger">
                      <XCircle className="h-3.5 w-3.5" />
                      غير قابل للوصول
                    </Badge>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3.5">
                <div className="text-[11px] text-text-muted">كود HTTP</div>
                <div className="mt-1 text-lg font-black text-text-primary font-mono tabular-nums" dir="ltr">
                  {status.http_status ?? '—'}
                </div>
              </div>
              <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3.5">
                <div className="text-[11px] text-text-muted">زمن الاستجابة</div>
                <div className="mt-1 text-lg font-black text-brand-amber font-mono tabular-nums" dir="ltr">
                  {status.latency_ms !== null ? `${status.latency_ms} ms` : '—'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-bg-base/70 p-3.5">
              <div className="mb-1 text-[11px] font-bold text-text-muted">رد n8n</div>
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-text-secondary" dir="ltr">
                {status.response_text || '—'}
              </pre>
              <div className="mt-2 text-[11px] text-text-muted">
                آخر فحص: {formatCairoDateTimeAr(status.checked_at)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Last Request & Last Error */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="stark-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-text-primary">
            <Activity className="h-4 w-4 text-emerald-400" />
            آخر طلب تحليل مسجل
          </div>
          {status?.last_request ? (
            <div className="space-y-1 text-xs">
              <div className="font-bold text-text-primary">{status.last_request.food_name}</div>
              <div className="font-mono text-text-muted" dir="ltr">
                {status.last_request.member_code}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Badge variant={status.last_request.status === 'success' ? 'success' : 'danger'}>
                  {status.last_request.status === 'success' ? 'ناجح' : 'فشل'}
                </Badge>
                <span className="text-[11px] text-text-muted">
                  {formatCairoDateTimeAr(status.last_request.created_at)}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-muted">لا توجد طلبات مسجلة بعد.</p>
          )}
        </div>

        <div className="stark-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-extrabold text-text-primary">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            آخر خطأ مسجل
          </div>
          {status?.last_error ? (
            <div className="space-y-1 text-xs">
              <div className="font-mono text-brand-amber" dir="ltr">
                {status.last_error.member_code}
              </div>
              <p className="text-red-200 leading-relaxed">{status.last_error.error_detail}</p>
              <div className="text-[11px] text-text-muted">
                {formatCairoDateTimeAr(status.last_error.created_at)}
              </div>
            </div>
          ) : (
            <p className="text-xs text-text-muted">لا توجد أخطاء مسجلة حاليًا.</p>
          )}
        </div>
      </div>
    </div>
  )
}
