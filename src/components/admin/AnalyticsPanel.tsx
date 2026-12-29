import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Users,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label, SelectField } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tilt3DCard } from '@/components/ui/Tilt3DCard'
import { formatCairoDateTimeAr } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { downloadArabicCsv, formatNum } from '@/lib/utils'
import type { AdminCoachInsights, AnalyticsSummary, MealLogRecord, StorageMeta } from '@/lib/types'

interface AnalyticsResponse {
  summary: AnalyticsSummary
  items: MealLogRecord[]
  total: number
  page: number
  pageSize: number
  storage: StorageMeta
}

interface AnalyticsPanelProps {
  token: string
}

export function AnalyticsPanel({ token }: AnalyticsPanelProps) {
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [memberCode, setMemberCode] = useState('')
  const [status, setStatus] = useState<'all' | 'success' | 'error'>('all')
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)

  const insightsQuery = useQuery({
    queryKey: ['admin-coach-insights'],
    queryFn: async () => {
      const res = await rpc<AdminCoachInsights>('get_admin_coach_insights', {}, token)
      return res.data
    },
  })

  const query = useQuery({
    queryKey: ['admin-analytics', fromDate, toDate, memberCode, status, page],
    queryFn: async () => {
      const res = await rpc<AnalyticsResponse>(
        'get_admin_analytics',
        {
          from_date: fromDate || undefined,
          to_date: toDate || undefined,
          member_code: memberCode || undefined,
          status,
          page,
          page_size: 50,
        },
        token,
      )
      if (res.error || !res.data) throw new Error(res.error?.message ?? 'تعذر تحميل التحليلات')
      return res.data
    },
  })

  async function handleExportCsv() {
    setExporting(true)
    const res = await rpc<AnalyticsResponse>(
      'get_admin_analytics',
      {
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        member_code: memberCode || undefined,
        status,
        export_all: true,
      },
      token,
    )
    setExporting(false)
    if (res.error || !res.data) return
    downloadArabicCsv(
      `starkgym-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'التاريخ والوقت',
        'كود العضو',
        'اسم العضو',
        'اسم الوجبة',
        'السعرات',
        'البروتين (جم)',
        'الكارب (جم)',
        'الدهون (جم)',
        'وزن الوجبة (جم)',
        'الهدف',
        'الحالة',
        'تفاصيل الخطأ',
      ],
      res.data.items.map((m) => [
        formatCairoDateTimeAr(m.created_at),
        m.member_code,
        m.member_name,
        m.food_name,
        m.calories,
        m.protein_g,
        m.carbs_g,
        m.fat_g,
        m.weight_g ?? '',
        m.goal,
        m.status === 'success' ? 'ناجح' : 'فشل',
        m.error_detail,
      ]),
    )
  }

  const summary = query.data?.summary
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 50))

  const kpis = [
    {
      label: 'إجمالي الأعضاء',
      value: summary?.total_members ?? 0,
      icon: Users,
      tone: 'text-text-primary',
    },
    {
      label: 'اشتراكات سارية',
      value: summary?.active_subscriptions ?? 0,
      icon: CheckCircle2,
      tone: 'text-emerald-400',
    },
    {
      label: 'تنتهي خلال أسبوع',
      value: summary?.expiring_within_week ?? 0,
      icon: AlertTriangle,
      tone: 'text-amber-400',
    },
    {
      label: 'إجمالي التحليلات',
      value: summary?.total_analyses ?? 0,
      icon: Activity,
      tone: 'text-brand-amber',
    },
    {
      label: 'تحليلات اليوم (القاهرة)',
      value: summary?.today_analyses ?? 0,
      icon: Flame,
      tone: 'text-brand-orange',
    },
    {
      label: 'متوسط السعرات',
      value: summary?.average_calories ?? 0,
      icon: Flame,
      tone: 'text-red-300',
      suffix: ' سعرة',
    },
  ]

  return (
    <div className="space-y-6 animate-fade-up">
      {/* 6 Interactive 3D KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <Tilt3DCard key={kpi.label} intensity={5.5} className="stark-card p-4 sm:p-5 h-full">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-text-muted">{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.tone}`} />
              </div>
              <div className={`mt-2 text-2xl font-black tabular-nums sm:text-3xl ${kpi.tone}`}>
                {formatNum(kpi.value)}
                {kpi.suffix && (
                  <span className="mr-1 text-xs font-bold text-text-muted">{kpi.suffix}</span>
                )}
              </div>
            </Tilt3DCard>
          )
        })}
      </div>

      {/* 7-day trend chart */}
      {summary && summary.daily_chart.length > 0 && (
        <div className="stark-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-text-primary">نشاط التحليلات (آخر 7 أيام)</h2>
              <p className="text-[11px] text-text-muted">محسوبة بتوقيت القاهرة (Africa/Cairo)</p>
            </div>
            {query.data?.storage && (
              <Badge variant={query.data.storage.backend === 'google_sheets' ? 'success' : 'brand'}>
                {query.data.storage.backend === 'google_sheets'
                  ? 'Google Sheets متصل'
                  : 'تخزين محلي تجريبي (جاهز لربط Sheets)'}
              </Badge>
            )}
          </div>
          <div className="h-48 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.daily_chart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#2b2622" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#8f8479"
                  tick={{ fill: '#8f8479', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="#8f8479"
                  tick={{ fill: '#8f8479', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(249, 115, 22, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#1c1917',
                    borderColor: '#3d352f',
                    borderRadius: '12px',
                    color: '#faf6f1',
                  }}
                  formatter={(v: number) => [v, 'عدد التحليلات']}
                />
                <Bar dataKey="count" fill="#f97316" radius={[6, 6, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Coach Insights: Goals Distribution, Top Members & Weekly Comparison */}
      {insightsQuery.data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="stark-card p-5 space-y-3.5">
            <h2 className="text-sm font-extrabold text-text-primary">توزيع أهداف الأعضاء</h2>
            <div className="space-y-3">
              {insightsQuery.data.goal_breakdown.map((g) => (
                <div key={g.goal} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-text-secondary">{g.goal}</span>
                    <span className="tabular-nums text-text-muted">
                      {g.count} تحليل ({g.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-bg-base">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        g.goal === 'تنشيف'
                          ? 'bg-rose-400'
                          : g.goal === 'تضخيم'
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                      }`}
                      style={{ width: `${g.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-[11px] text-text-muted tabular-nums">
              <span>
                متوسط السعرات هذا الأسبوع:{' '}
                <strong className="text-brand-gold">
                  {formatNum(insightsQuery.data.this_week_avg_cal)} سعرة
                </strong>
              </span>
              <span>
                الأسبوع السابق: {formatNum(insightsQuery.data.last_week_avg_cal)} سعرة
              </span>
            </div>
          </div>

          <div className="stark-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-text-primary">أكثر الأعضاء التزامًا</h2>
            <div className="divide-y divide-border-subtle">
              {insightsQuery.data.top_members.length === 0 ? (
                <p className="py-4 text-center text-xs text-text-muted">لا توجد بيانات كافية بعد.</p>
              ) : (
                insightsQuery.data.top_members.map((tm, idx) => (
                  <div
                    key={tm.member_code}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg stark-gradient-soft border border-brand-orange/30 font-black text-brand-gold tabular-nums">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="font-extrabold text-text-primary">{tm.member_name}</div>
                        <div className="font-mono text-[10px] text-text-muted" dir="ltr">
                          {tm.member_code}
                        </div>
                      </div>
                    </div>
                    <div className="text-left tabular-nums">
                      <div className="font-black text-brand-amber">{tm.meals_count} وجبة</div>
                      <div className="text-[10px] text-text-muted">
                        متوسط {formatNum(tm.avg_calories)} سعرة
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Filters + Export */}
      <div className="stark-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-text-primary">سجل تحليلات الوجبات</h2>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleExportCsv}
            disabled={exporting || (query.data?.total ?? 0) === 0}
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'جارٍ التصدير...' : 'تصدير CSV (عربي)'}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="f-from">من تاريخ</Label>
            <Input
              id="f-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <div>
            <Label htmlFor="f-to">إلى تاريخ</Label>
            <Input
              id="f-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <div>
            <Label htmlFor="f-code">كود العضو</Label>
            <Input
              id="f-code"
              value={memberCode}
              onChange={(e) => {
                setMemberCode(e.target.value.toUpperCase())
                setPage(1)
              }}
              placeholder="مثال: STARK101"
              dir="ltr"
              className="font-mono uppercase"
            />
          </div>
          <div>
            <Label htmlFor="f-status">الحالة</Label>
            <SelectField
              id="f-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as 'all' | 'success' | 'error')
                setPage(1)
              }}
            >
              <option value="all">الكل</option>
              <option value="success">ناجح فقط</option>
              <option value="error">فشل فقط</option>
            </SelectField>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-border-subtle">
          <table className="w-full min-w-[720px] text-right text-xs">
            <thead className="bg-bg-elevated text-text-secondary">
              <tr>
                <th className="px-3.5 py-3 font-extrabold">التاريخ</th>
                <th className="px-3.5 py-3 font-extrabold">العضو</th>
                <th className="px-3.5 py-3 font-extrabold">الوجبة</th>
                <th className="px-3.5 py-3 font-extrabold">السعرات</th>
                <th className="px-3.5 py-3 font-extrabold">الماكروز</th>
                <th className="px-3.5 py-3 font-extrabold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle bg-bg-base/50">
              {query.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-muted">
                    جارٍ التحميل...
                  </td>
                </tr>
              ) : (query.data?.items.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-text-muted">
                    لا توجد محاولات مطابقة للفلاتر الحالية.
                  </td>
                </tr>
              ) : (
                query.data!.items.map((row) => (
                  <tr key={row.id} className="hover:bg-bg-elevated/60 transition-colors">
                    <td className="px-3.5 py-3 text-text-muted whitespace-nowrap">
                      {formatCairoDateTimeAr(row.created_at)}
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="font-bold text-text-primary">{row.member_name}</div>
                      <div className="font-mono text-[11px] text-text-muted" dir="ltr">
                        {row.member_code}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 max-w-[220px]">
                      <div className="font-bold text-text-primary truncate">{row.food_name}</div>
                      {row.status === 'error' && row.error_detail && (
                        <div className="mt-0.5 text-[11px] text-red-300 line-clamp-2">
                          {row.error_detail}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3 font-black text-brand-amber tabular-nums">
                      {row.status === 'success' ? formatNum(row.calories) : '—'}
                    </td>
                    <td className="px-3.5 py-3 tabular-nums text-[11px] text-text-secondary">
                      {row.status === 'success' ? (
                        <span>
                          ب {row.protein_g} · ك {row.carbs_g} · د {row.fat_g}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      {row.status === 'success' ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          ناجح
                        </Badge>
                      ) : (
                        <Badge variant="danger">
                          <XCircle className="h-3 w-3" />
                          فشل
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
          <span className="tabular-nums">
            إجمالي النتائج: <strong className="text-text-primary">{query.data?.total ?? 0}</strong>{' '}
            · صفحة {page} من {totalPages} (50 صف بالصفحة)
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
