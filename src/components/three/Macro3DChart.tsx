import { useEffect, useRef, useState } from 'react'
import { formatNum } from '@/lib/utils'

interface Macro3DChartProps {
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
}

/**
 * Compact interactive 3D sculpted macro torus powered by Three.js.
 * Renders Protein (crimson), Carbs (amber), and Fat (sky) as beveled
 * glossy floating arcs that gently tilt with pointer movement.
 */
export function Macro3DChart({ calories, proteinG, carbsG, fatG }: Macro3DChartProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let disposed = false
    let cleanup: (() => void) | undefined

    ;(async () => {
      try {
        const [THREE, { RoomEnvironment }] = await Promise.all([
          import('three'),
          import('three/examples/jsm/environments/RoomEnvironment.js'),
        ])
        if (disposed || !host) return

        const test = document.createElement('canvas')
        if (!(test.getContext('webgl2') || test.getContext('webgl'))) {
          setFallback(true)
          return
        }

        const size = 184
        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30)
        camera.position.set(0, 0.25, 4.15)

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(size, size)
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.15
        host.innerHTML = ''
        host.appendChild(renderer.domElement)

        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex

        const disposables: Array<{ dispose: () => void }> = [envTex, pmrem]
        const track = <T extends { dispose: () => void }>(d: T): T => {
          disposables.push(d)
          return d
        }

        const key = new THREE.DirectionalLight(0xfff4e6, 2.2)
        key.position.set(3, 4, 5)
        scene.add(key)

        const rim = new THREE.PointLight(0xf97316, 10, 12)
        rim.position.set(-3, -2, 2)
        scene.add(rim)

        const group = new THREE.Group()
        scene.add(group)

        const total = Math.max(1, proteinG * 4 + carbsG * 4 + fatG * 9)
        const gap = 0.13
        const slices = [
          { share: Math.max(0.08, (proteinG * 4) / total), color: 0xef4444, emissive: 0x991b1b },
          { share: Math.max(0.08, (carbsG * 4) / total), color: 0xf59e0b, emissive: 0x92400e },
          { share: Math.max(0.08, (fatG * 9) / total), color: 0x38bdf8, emissive: 0x075985 },
        ]
        const sumShare = slices.reduce((s, x) => s + x.share, 0)
        let angle = Math.PI / 2

        for (const sl of slices) {
          const arcFull = (sl.share / sumShare) * Math.PI * 2
          const arc = Math.max(0.18, arcFull - gap)
          const geo = track(new THREE.TorusGeometry(1.06, 0.24, 24, 48, arc))
          const mat = track(
            new THREE.MeshStandardMaterial({
              color: sl.color,
              emissive: sl.emissive,
              emissiveIntensity: 0.42,
              metalness: 0.35,
              roughness: 0.18,
            }),
          )
          const mesh = new THREE.Mesh(geo, mat)
          mesh.rotation.z = angle
          group.add(mesh)

          // Rounded end caps so each arc looks machined and solid
          const capGeo = track(new THREE.SphereGeometry(0.24, 18, 18))
          const c1 = new THREE.Mesh(capGeo, mat)
          c1.position.set(Math.cos(angle) * 1.06, Math.sin(angle) * 1.06, 0)
          const c2 = new THREE.Mesh(capGeo, mat)
          c2.position.set(Math.cos(angle + arc) * 1.06, Math.sin(angle + arc) * 1.06, 0)
          group.add(c1, c2)

          angle += arcFull
        }

        // Delicate outer titanium frame ring
        const frameGeo = track(new THREE.TorusGeometry(1.42, 0.015, 10, 72))
        const frameMat = track(
          new THREE.MeshStandardMaterial({
            color: 0xfb923c,
            emissive: 0xf97316,
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.45,
          }),
        )
        const frame = new THREE.Mesh(frameGeo, frameMat)
        group.add(frame)

        let tx = 0.22
        let ty = -0.2
        const onMove = (e: PointerEvent) => {
          const r = host.getBoundingClientRect()
          const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1
          const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1
          ty = nx * 0.6
          tx = ny * 0.45
        }
        const onLeave = () => {
          tx = 0.22
          ty = -0.2
        }
        host.addEventListener('pointermove', onMove)
        host.addEventListener('pointerleave', onLeave)

        let raf = 0
        const clock = new THREE.Clock()
        const tick = () => {
          if (disposed) return
          raf = window.requestAnimationFrame(tick)
          const t = clock.getElapsedTime()
          group.rotation.x += (tx + Math.sin(t * 0.9) * 0.08 - group.rotation.x) * 0.08
          group.rotation.y += (ty + Math.cos(t * 0.7) * 0.14 - group.rotation.y) * 0.08
          frame.rotation.z = t * 0.35
          renderer.render(scene, camera)
        }
        tick()

        cleanup = () => {
          window.cancelAnimationFrame(raf)
          host.removeEventListener('pointermove', onMove)
          host.removeEventListener('pointerleave', onLeave)
          disposables.forEach((d) => d.dispose())
          renderer.dispose()
        }
      } catch {
        setFallback(true)
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [calories, proteinG, carbsG, fatG])

  return (
    <div className="relative mx-auto flex h-[184px] w-[184px] shrink-0 items-center justify-center">
      {!fallback ? (
        <div ref={hostRef} className="h-[184px] w-[184px]" aria-hidden="true" />
      ) : (
        <div className="h-36 w-36 rounded-full border-[14px] border-brand-orange/70 shadow-inner" />
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] font-bold text-text-muted">إجمالي السعرات</span>
        <span className="text-2xl font-black stark-text-gradient tabular-nums leading-tight">
          {formatNum(calories)}
        </span>
        <span className="text-[10px] font-semibold text-text-secondary">سعرة</span>
      </div>
    </div>
  )
}
