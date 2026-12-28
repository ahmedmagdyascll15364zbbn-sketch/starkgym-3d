import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Flame, History, Search } from 'lucide-react'
import { Input } from './ui/input'
import { Badge } from './ui/badge'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { ResultCard } from './ResultCard'
import { formatCairoDateTimeAr } from '@/lib/cairo-time'
import { rpc } from '@/lib/supabase'
import { formatNum } from '@/lib/utils'
import type { Member } from '@/lib/members'
import type { MealLogRecord } from '@/lib/types'

interface MemberHistoryProps {
  member: Member
}

export function MemberHistory({ member }: MemberHistoryProps) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<MealLogRecord | null>(null)

  const query = useQuery({
    queryKey: ['member-history', member.code],
    queryFn: async () => {
      const res = await rpc<MealLogRecord[]>('get_member_meal_logs', {
        member_code: member.code,
        limit: 100,
      })
      if (res.error || !res.data) return []
      return res.data
    },
  })

  const items = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = query.data ?? []
    if (!q) return list
    return list.filter(
      (m) => m.food_name.toLowerCase().includes(q) || m.goal.toLowerCase().includes(q),
    )
  }, [query.data, search])

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-black text-text-primary sm:text-2xl">سجل التحليلات</h1>
          <p className="text-xs text-text-muted">آخر 100 تحليل ناجح لحسابك — اضغط على أي وجبة للتفاصيل.</p>
        </div>
        <Badge variant="brand" className="tabular-nums">
          {items.length} وجبة
        </Badge>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث باسم الوجبة أو الهدف..."
          className="pr-10"
        />
      </div>

      {query.isLoading ? (
        <div className="stark-card p-8 text-center text-sm text-text-muted">جارٍ تحميل السجل...</div>
      ) : items.length === 0 ? (
        <div className="stark-card p-8 text-center space-y-2">
          <History className="mx-auto h-7 w-7 text-text-muted/70" />
          <p className="text-sm font-bold text-text-secondary">لا توجد تحليلات مطابقة</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((meal) => (
            <button
              key={meal.id}
              type="button"
              onClick={() => setSelected(meal)}
              className="stark-card w-full p-4 text-right transition-all hover:border-brand-orange/40 hover:bg-bg-elevated cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-text-primary">{meal.food_name}</span>
                    <Badge variant="default">{meal.goal}</Badge>
                  </div>
                  <div className="text-[11px] text-text-muted">
                    {formatCairoDateTimeAr(meal.created_at)}
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] tabular-nums">
                    <span className="text-red-300">ب {formatNum(meal.protein_g)} جم</span>
                    <span className="text-amber-300">ك {formatNum(meal.carbs_g)} جم</span>
                    <span className="text-sky-300">د {formatNum(meal.fat_g)} جم</span>
                  </div>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1 rounded-xl stark-gradient-soft border border-brand-orange/25 px-3 py-1.5 text-sm font-black text-brand-amber tabular-nums">
                  <Flame className="h-3.5 w-3.5" />
                  {formatNum(meal.calories)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl p-0 bg-transparent border-0 shadow-none">
          <DialogTitle className="sr-only">{selected?.food_name ?? 'نتيجة التحليل'}</DialogTitle>
          {selected?.result && <ResultCard result={selected.result} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
