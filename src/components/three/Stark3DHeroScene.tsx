import { useEffect, useRef, useState } from 'react'
import { useLiteMode } from '@/lib/performance'

interface Stark3DHeroSceneProps {
  className?: string
  compact?: boolean
}

/**
 * Upgraded real-time WebGL 3D centerpiece for StarkGym.
 * Features a sculpted obsidian-and-gold Olympic dumbbell with beveled plates,
 * dual molten crimson/amber calibration rings, triple titanium gyro orbits,
 * a glowing floor halo platform, and warm rising embers.
 * Automatically switches to a sleek CSS/photo fallback when Lite mode is enabled.
 */
export function Stark3DHeroScene({ className = '', compact = false }: Stark3DHeroSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)
  const [liteMode] = useLiteMode()

  useEffect(() => {
    if (liteMode) return
    const container = containerRef.current
    if (!container) return

    let disposed = false
    let cleanupFn: (() => void) | undefined

    ;(async () => {
      try {
        const [THREE, { RoomEnvironment }] = await Promise.all([
          import('three'),
          import('three/examples/jsm/environments/RoomEnvironment.js'),
        ])
        if (disposed || !container) return

        const testCanvas = document.createElement('canvas')
        const gl =
          testCanvas.getContext('webgl2') ||
          testCanvas.getContext('webgl') ||
          testCanvas.getContext('experimental-webgl')
        if (!gl) {
          setFallback(true)
          return
        }

        const width = container.clientWidth || 560
        const height = container.clientHeight || (compact ? 180 : 320)

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100)
        camera.position.set(0, compact ? 0.65 : 0.82, compact ? 6.0 : 6.55)

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.24
        renderer.outputColorSpace = THREE.SRGBColorSpace
        container.appendChild(renderer.domElement)

        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex

        const disposables: Array<{ dispose: () => void }> = [envTex, pmrem]
        const track = <T extends { dispose: () => void }>(item: T): T => {
          disposables.push(item)
          return item
        }

        // Studio lighting: warm champagne key + molten coral rim + solar gold fill + cyan micro-rim
        scene.add(new THREE.AmbientLight(0x2d2018, 0.68))

        const keyLight = new THREE.DirectionalLight(0xfff5e4, 3.1)
        keyLight.position.set(5, 6.5, 5.5)
        scene.add(keyLight)

        const crimsonRim = new THREE.PointLight(0xff3b30, 26, 20, 1.35)
        crimsonRim.position.set(-4.8, 2.5, -1.6)
        scene.add(crimsonRim)

        const goldFill = new THREE.PointLight(0xffa726, 22, 20, 1.35)
        goldFill.position.set(4.5, -1.8, 2.8)
        scene.add(goldFill)

        const topAccent = new THREE.PointLight(0xffd166, 12, 14, 1.5)
        topAccent.position.set(0, 4.2, -1.2)
        scene.add(topAccent)

        // PBR Luxury Athletic Materials
        const obsidianSteel = track(
          new THREE.MeshStandardMaterial({
            color: 0x1a1614,
            metalness: 0.9,
            roughness: 0.24,
          }),
        )
        const brushedBronzeIron = track(
          new THREE.MeshStandardMaterial({
            color: 0x2f2520,
            metalness: 0.85,
            roughness: 0.36,
          }),
        )
        const chromeShaft = track(
          new THREE.MeshStandardMaterial({
            color: 0xe5ddd4,
            metalness: 0.98,
            roughness: 0.13,
          }),
        )
        const champagneGold = track(
          new THREE.MeshStandardMaterial({
            color: 0xffc66d,
            metalness: 0.95,
            roughness: 0.2,
            emissive: 0xb45309,
            emissiveIntensity: 0.25,
          }),
        )
        const gripKnurl = track(
          new THREE.MeshStandardMaterial({
            color: 0x6f6258,
            metalness: 0.88,
            roughness: 0.58,
          }),
        )
        const accentGoldGlow = track(
          new THREE.MeshStandardMaterial({
            color: 0xffb340,
            emissive: 0xff8c1a,
            emissiveIntensity: 1.65,
            metalness: 0.35,
            roughness: 0.2,
          }),
        )
        const accentRedGlow = track(
          new THREE.MeshStandardMaterial({
            color: 0xff453a,
            emissive: 0xff3b30,
            emissiveIntensity: 1.5,
            metalness: 0.35,
            roughness: 0.22,
          }),
        )
        const gyroMetal = track(
          new THREE.MeshStandardMaterial({
            color: 0x6e594a,
            metalness: 0.94,
            roughness: 0.18,
            transparent: true,
            opacity: 0.72,
          }),
        )

        // Glowing reflective platform ring underneath
        const platformGroup = new THREE.Group()
        platformGroup.position.set(0, compact ? -1.45 : -1.55, 0)
        platformGroup.rotation.x = Math.PI / 2
        scene.add(platformGroup)

        const haloOuter = new THREE.Mesh(
          track(new THREE.TorusGeometry(2.35, 0.018, 12, 96)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xff9a1f,
              emissive: 0xff7a18,
              emissiveIntensity: 1.35,
              transparent: true,
              opacity: 0.55,
            }),
          ),
        )
        const haloInner = new THREE.Mesh(
          track(new THREE.TorusGeometry(1.55, 0.012, 12, 84)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xff3b30,
              emissive: 0xff3b30,
              emissiveIntensity: 1.2,
              transparent: true,
              opacity: 0.42,
            }),
          ),
        )
        platformGroup.add(haloOuter, haloInner)

        // Root dumbbell & orbit assembly
        const heroGroup = new THREE.Group()
        heroGroup.rotation.set(0.2, -0.35, -0.13)
        scene.add(heroGroup)

        const dumbbell = new THREE.Group()
        heroGroup.add(dumbbell)

        // Chrome shaft
        const shaftGeo = track(new THREE.CylinderGeometry(0.112, 0.112, 3.9, 32))
        shaftGeo.rotateZ(Math.PI / 2)
        dumbbell.add(new THREE.Mesh(shaftGeo, chromeShaft))

        // Knurled grip handle
        const gripGeo = track(new THREE.CylinderGeometry(0.134, 0.134, 1.38, 32))
        gripGeo.rotateZ(Math.PI / 2)
        dumbbell.add(new THREE.Mesh(gripGeo, gripKnurl))

        // Precision gold grip divider rings
        const gripRingGeo = track(new THREE.TorusGeometry(0.138, 0.016, 16, 48))
        gripRingGeo.rotateY(Math.PI / 2)
        for (const x of [-0.68, -0.26, 0, 0.26, 0.68]) {
          const mat = x === 0 ? champagneGold : Math.abs(x) > 0.5 ? accentGoldGlow : obsidianSteel
          const r = new THREE.Mesh(gripRingGeo, mat)
          r.position.x = x
          dumbbell.add(r)
        }

        const buildSide = (sign: 1 | -1) => {
          const side = new THREE.Group()

          // Dual stepped machined locking collar
          const collarOuter = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.26, 0.23, 0.16, 32)).rotateZ(Math.PI / 2),
            champagneGold,
          )
          collarOuter.position.x = sign * 0.88
          const collarInner = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 32)).rotateZ(Math.PI / 2),
            chromeShaft,
          )
          collarInner.position.x = sign * 1.02
          side.add(collarOuter, collarInner)

          // Sculpted Olympic hex plates with beveled rings
          const plates = [
            { x: 1.28, r: 0.96, w: 0.24, mat: obsidianSteel, ringMat: accentRedGlow, ringR: 0.68 },
            { x: 1.58, r: 0.89, w: 0.22, mat: brushedBronzeIron, ringMat: accentGoldGlow, ringR: 0.58 },
            { x: 1.84, r: 0.66, w: 0.17, mat: obsidianSteel, ringMat: champagneGold, ringR: 0.42 },
          ]

          for (const p of plates) {
            const pGeo = track(new THREE.CylinderGeometry(p.r, p.r, p.w, 12))
            pGeo.rotateZ(Math.PI / 2)
            const mesh = new THREE.Mesh(pGeo, p.mat)
            mesh.position.x = sign * p.x
            side.add(mesh)

            const lipGeo = track(new THREE.TorusGeometry(p.r - 0.02, 0.04, 14, 48))
            lipGeo.rotateY(Math.PI / 2)
            const lipIn = new THREE.Mesh(lipGeo, obsidianSteel)
            lipIn.position.x = sign * (p.x - p.w * 0.46)
            const lipOut = new THREE.Mesh(lipGeo, champagneGold)
            lipOut.position.x = sign * (p.x + p.w * 0.46)
            side.add(lipIn, lipOut)

            const grooveGeo = track(new THREE.TorusGeometry(p.ringR, 0.024, 16, 56))
            grooveGeo.rotateY(Math.PI / 2)
            const grooveOut = new THREE.Mesh(grooveGeo, p.ringMat)
            grooveOut.position.x = sign * (p.x + p.w * 0.51)
            side.add(grooveOut)
          }

          // Outer hex bolt end cap with glowing core ring
          const capGeo = track(new THREE.CylinderGeometry(0.19, 0.23, 0.12, 6))
          capGeo.rotateZ(Math.PI / 2)
          const cap = new THREE.Mesh(capGeo, chromeShaft)
          cap.position.x = sign * 1.98
          side.add(cap)

          const coreGlowGeo = track(new THREE.TorusGeometry(0.125, 0.02, 12, 32))
          coreGlowGeo.rotateY(Math.PI / 2)
          const coreGlow = new THREE.Mesh(coreGlowGeo, accentGoldGlow)
          coreGlow.position.x = sign * 2.045
          side.add(coreGlow)

          return side
        }

        dumbbell.add(buildSide(1), buildSide(-1))

        // Triple titanium orbital rings
        const ring1 = new THREE.Mesh(
          track(new THREE.TorusGeometry(2.58, 0.02, 16, 120)),
          gyroMetal,
        )
        ring1.rotation.set(Math.PI * 0.36, 0.25, 0.1)
        heroGroup.add(ring1)

        const ring2 = new THREE.Mesh(
          track(new THREE.TorusGeometry(2.88, 0.013, 16, 120)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xffa726,
              emissive: 0xff3b30,
              emissiveIntensity: 1.2,
              transparent: true,
              opacity: 0.48,
            }),
          ),
        )
        ring2.rotation.set(-Math.PI * 0.28, -0.42, 0.3)
        heroGroup.add(ring2)

        const ring3 = new THREE.Mesh(
          track(new THREE.TorusGeometry(3.14, 0.009, 12, 120)),
          track(
            new THREE.MeshStandardMaterial({
              color: 0xffd166,
              emissive: 0xffa726,
              emissiveIntensity: 0.9,
              transparent: true,
              opacity: 0.32,
            }),
          ),
        )
        ring3.rotation.set(Math.PI * 0.16, 0.58, -0.25)
        heroGroup.add(ring3)

        // Orbiting glowing beacon beads
        const beadA = new THREE.Mesh(track(new THREE.SphereGeometry(0.06, 16, 16)), accentGoldGlow)
        const beadB = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 16, 16)), accentRedGlow)
        ring2.add(beadA)
        ring3.add(beadB)

        // Warm rising ember particles
        const particleCount = compact ? 44 : 88
        const positions = new Float32Array(particleCount * 3)
        const speeds = new Float32Array(particleCount)
        for (let i = 0; i < particleCount; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 9.5
          positions[i * 3 + 1] = (Math.random() - 0.5) * 5.6
          positions[i * 3 + 2] = (Math.random() - 0.5) * 4.8 - 0.6
          speeds[i] = 0.002 + Math.random() * 0.006
        }
        const particleGeo = track(new THREE.BufferGeometry())
        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))

        const spriteCanvas = document.createElement('canvas')
        spriteCanvas.width = 64
        spriteCanvas.height = 64
        const sctx = spriteCanvas.getContext('2d')
        if (sctx) {
          const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30)
          grad.addColorStop(0, 'rgba(255, 232, 175, 1)')
          grad.addColorStop(0.38, 'rgba(255, 140, 26, 0.72)')
          grad.addColorStop(1, 'rgba(255, 59, 48, 0)')
          sctx.fillStyle = grad
          sctx.fillRect(0, 0, 64, 64)
        }
        const spriteTex = track(new THREE.CanvasTexture(spriteCanvas))
        const particles = new THREE.Points(
          particleGeo,
          track(
            new THREE.PointsMaterial({
              map: spriteTex,
              size: compact ? 0.14 : 0.18,
              transparent: true,
              opacity: 0.78,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            }),
          ),
        )
        scene.add(particles)

        let targetRotX = 0.2
        let targetRotY = -0.35
        let isDragging = false
        let lastX = 0
        let lastY = 0
        let autoSpinOffset = 0

        const onPointerDown = (e: PointerEvent) => {
          isDragging = true
          lastX = e.clientX
          lastY = e.clientY
        }
        const onPointerMove = (e: PointerEvent) => {
          if (isDragging) {
            const dx = e.clientX - lastX
            const dy = e.clientY - lastY
            lastX = e.clientX
            lastY = e.clientY
            targetRotY += dx * 0.009
            targetRotX = Math.max(-0.85, Math.min(0.85, targetRotX + dy * 0.006))
          } else {
            const rect = container.getBoundingClientRect()
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
            const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
            targetRotY = -0.35 + nx * 0.42
            targetRotX = 0.2 + ny * 0.24
          }
        }
        const onPointerUp = () => {
          isDragging = false
        }

        container.addEventListener('pointerdown', onPointerDown)
        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerUp)

        const resizeObserver = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect
          if (!rect || rect.width < 10 || rect.height < 10) return
          camera.aspect = rect.width / rect.height
          camera.updateProjectionMatrix()
          renderer.setSize(rect.width, rect.height)
        })
        resizeObserver.observe(container)

        let rafId = 0
        const clock = new THREE.Clock()

        const animate = () => {
          if (disposed) return
          rafId = window.requestAnimationFrame(animate)
          const t = clock.getElapsedTime()

          if (!isDragging) autoSpinOffset += 0.004

          heroGroup.rotation.y +=
            (targetRotY + Math.sin(t * 0.42) * 0.14 + autoSpinOffset * 0.35 - heroGroup.rotation.y) *
            0.065
          heroGroup.rotation.x +=
            (targetRotX + Math.cos(t * 0.5) * 0.055 - heroGroup.rotation.x) * 0.065
          heroGroup.position.y = Math.sin(t * 1.15) * 0.12

          ring1.rotation.z = t * 0.24
          ring2.rotation.z = -t * 0.34
          ring3.rotation.z = t * 0.18
          beadA.position.set(Math.cos(t * 1.45) * 2.88, Math.sin(t * 1.45) * 2.88, 0)
          beadB.position.set(Math.cos(-t * 1.1) * 3.14, Math.sin(-t * 1.1) * 3.14, 0)

          haloOuter.scale.setScalar(1 + Math.sin(t * 1.3) * 0.035)
          haloInner.scale.setScalar(1 + Math.cos(t * 1.7) * 0.045)

          const posAttr = particleGeo.getAttribute('position') as {
            array: Float32Array
            needsUpdate: boolean
          }
          for (let i = 0; i < particleCount; i++) {
            let y = posAttr.array[i * 3 + 1] + speeds[i]
            if (y > 2.85) y = -2.85
            posAttr.array[i * 3 + 1] = y
          }
          posAttr.needsUpdate = true

          crimsonRim.intensity = 24 + Math.sin(t * 1.65) * 5
          goldFill.intensity = 20 + Math.cos(t * 1.35) * 4

          renderer.render(scene, camera)
        }
        animate()

        cleanupFn = () => {
          window.cancelAnimationFrame(rafId)
          resizeObserver.disconnect()
          container.removeEventListener('pointerdown', onPointerDown)
          window.removeEventListener('pointermove', onPointerMove)
          window.removeEventListener('pointerup', onPointerUp)
          disposables.forEach((d) => d.dispose())
          renderer.dispose()
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement)
          }
        }
      } catch {
        setFallback(true)
      }
    })()

    return () => {
      disposed = true
      cleanupFn?.()
    }
  }, [compact, liteMode])

  if (fallback || liteMode) {
    return (
      <div className={`relative overflow-hidden ${className}`}>
        <img
          src="/images/hero-gym.jpg"
          alt="StarkGym صالة تدريب حديثة"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bg-surface via-bg-surface/40 to-transparent" />
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`relative select-none touch-none cursor-grab active:cursor-grabbing ${className}`}
      aria-label="نموذج ثلاثي الأبعاد لدمبل StarkGym التفاعلي"
    />
  )
}
