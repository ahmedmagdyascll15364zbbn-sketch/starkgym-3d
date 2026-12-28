import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  showMark?: boolean
  size?: 'sm' | 'md' | 'lg'
}

export function Logo({ className, showMark = true, size = 'md' }: LogoProps) {
  const textSize =
    size === 'lg' ? 'text-2xl sm:text-3xl' : size === 'sm' ? 'text-lg' : 'text-xl'
  const markSize = size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-6 w-6' : 'h-7 w-7'

  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)} dir="ltr">
      {showMark && (
        <span
          className={cn(
            'stark-gradient inline-flex shrink-0 items-center justify-center rounded-lg shadow-[0_4px_16px_rgba(229,57,53,0.32)]',
            markSize,
          )}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] text-white" fill="none">
            <path
              d="M3 10.5v3M6 8v8M18 8v8M21 10.5v3M6 12h12"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
      <span className={cn('font-black tracking-tight text-text-primary leading-none', textSize)}>
        Stark<span className="stark-text-gradient">Gym</span>
      </span>
    </span>
  )
}
