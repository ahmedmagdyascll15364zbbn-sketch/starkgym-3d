import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'bg-bg-elevated text-text-secondary border border-border-subtle',
        brand: 'bg-brand-orange/15 text-brand-amber border border-brand-orange/30',
        success: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
        warning: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
        danger: 'bg-red-500/15 text-red-300 border border-red-500/30',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
