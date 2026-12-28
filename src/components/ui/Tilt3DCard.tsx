import { useRef, useState, type ReactNode } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { cn } from '@/lib/utils'

interface Tilt3DCardProps {
  children: ReactNode
  className?: string
  intensity?: number
  glare?: boolean
}

/**
 * Interactive 3D perspective tilt card with spring damping and a warm
 * cursor-following spotlight glare for elevated tactile depth.
 */
export function Tilt3DCard({
  children,
  className,
  intensity = 6,
  glare = true,
}: Tilt3DCardProps) {
  const ref = useRef<HTMLDivElement>(null)
  const rawX = useMotionValue(0.5)
  const rawY = useMotionValue(0.5)
  const [hovered, setHovered] = useState(false)

  const x = useSpring(rawX, { stiffness: 260, damping: 24 })
  const y = useSpring(rawY, { stiffness: 260, damping: 24 })

  const rotateX = useTransform(y, [0, 1], [intensity, -intensity])
  const rotateY = useTransform(x, [0, 1], [-intensity, intensity])
  const glareBg = useTransform([x, y], ([lx, ly]: number[]) => {
    return `radial-gradient(340px circle at ${lx * 100}% ${ly * 100}%, rgba(249, 115, 22, 0.14), rgba(229, 57, 53, 0.04) 42%, transparent 72%)`
  })

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    rawX.set((e.clientX - rect.left) / Math.max(1, rect.width))
    rawY.set((e.clientY - rect.top) / Math.max(1, rect.height))
  }

  function handleLeave() {
    setHovered(false)
    rawX.set(0.5)
    rawY.set(0.5)
  }

  return (
    <div style={{ perspective: '1100px' }} className="w-full">
      <motion.div
        ref={ref}
        onPointerEnter={() => setHovered(true)}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={cn(
          'relative overflow-hidden transition-shadow duration-300 will-change-transform',
          hovered && 'shadow-[0_22px_55px_-18px_rgba(229,57,53,0.28)]',
          className,
        )}
      >
        {glare && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareBg, opacity: hovered ? 1 : 0 }}
            className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          />
        )}
        <div className="relative z-20">{children}</div>
      </motion.div>
    </div>
  )
}
