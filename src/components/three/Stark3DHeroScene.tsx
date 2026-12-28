import { useEffect, useRef, useState } from 'react'

interface Stark3DHeroSceneProps {
  className?: string
  compact?: boolean
}

/**
 * Interactive real-time WebGL 3D centerpiece for StarkGym.
 * Procedurally renders a sculpted obsidian-and-steel Olympic dumbbell with
 * glowing crimson-amber calibration rings, orbiting titanium gyro rings, and
 * warm floating embers under a studio PMREM environment map.
 */
export function Stark3DHeroScene({ className = '', compact = false }: Stark3DHeroSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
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

        // Detect WebGL capability safely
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
        const height = container.clientHeight || (compact ? 220 : 340)

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100)
        camera.position.set(0, compact ? 0.55 : 0.7, compact ? 5.9 : 6.4)

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.18
        renderer.outputColorSpace = THREE.SRGBColorSpace
        container.appendChild(renderer.domElement)

        // Procedural studio environment for crisp metallic reflections
        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex

        // Track disposable resources
        const disposables: Array<{ dispose: () => void }> = [envTex, pmrem]
        const track = <T extends { dispose: () => void }>(item: T): T => {
          disposables.push(item)
          return item
        }

        // Studio lighting: warm tungsten key + crimson rim + orange bounce
        const ambient = new THREE.AmbientLight(0x2a1f1b, 0.65)
        scene.add(ambient)

        const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.8)
        keyLight.position.set(5, 6, 5)
        scene.add(keyLight)

        const crimsonRim = new THREE.PointLight(0xe53935, 22, 18, 1.4)
        crimsonRim.position.set(-4.5, 2.2, -1.5)
        scene.add(crimsonRim)

        const amberFill = new THREE.PointLight(0xf97316, 18, 18, 1.4)
        amberFill.position.set(4.2, -2.0, 2.6)
        scene.add(amberFill)

        // PBR Materials
        const obsidianSteel = track(
          new THREE.MeshStandardMaterial({
            color: 0x1b1918,
            metalness: 0.88,
            roughness: 0.28,
          }),
        )
        const brushedIron = track(
          new THREE.MeshStandardMaterial({
            color: 0x2c2725,
            metalness: 0.82,
            roughness: 0.42,
          }),
        )
        const chromeShaft = track(
          new THREE.MeshStandardMaterial({
            color: 0xd8d2cb,
            metalness: 0.96,
            roughness: 0.16,
          }),
        )
        const gripKnurl = track(
          new THREE.MeshStandardMaterial({
            color: 0x766e66,
            metalness: 0.9,
            roughness: 0.56,
          }),
        )
        const accentOrangeGlow = track(
          new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xf97316,
            emissiveIntensity: 1.5,
            metalness: 0.4,
            roughness: 0.22,
          }),
        )
        const accentRedGlow = track(
          new THREE.MeshStandardMaterial({
            color: 0xe53935,
            emissive: 0xe53935,
            emissiveIntensity: 1.35,
            metalness: 0.4,
            roughness: 0.25,
          }),
        )
        const gyroMetal = track(
          new THREE.MeshStandardMaterial({
            color: 0x453b35,
            metalness: 0.92,
            roughness: 0.22,
            transparent: true,
            opacity: 0.72,
          }),
        )

        // Root assembly
        const heroGroup = new THREE.Group()
        heroGroup.rotation.set(0.18, -0.35, -0.14)
        scene.add(heroGroup)

        const dumbbell = new THREE.Group()
        heroGroup.add(dumbbell)

        // Center shaft
        const shaftGeo = track(new THREE.CylinderGeometry(0.115, 0.115, 3.8, 32))
        shaftGeo.rotateZ(Math.PI / 2)
        dumbbell.add(new THREE.Mesh(shaftGeo, chromeShaft))

        // Knurled grip handle
        const gripGeo = track(new THREE.CylinderGeometry(0.132, 0.132, 1.35, 32))
        gripGeo.rotateZ(Math.PI / 2)
        dumbbell.add(new THREE.Mesh(gripGeo, gripKnurl))

        // Grip divider rings
        const gripRingGeo = track(new THREE.TorusGeometry(0.136, 0.015, 16, 48))
        gripRingGeo.rotateY(Math.PI / 2)
        for (const x of [-0.68, -0.25, 0.25, 0.68]) {
          const r = new THREE.Mesh(gripRingGeo, Math.abs(x) > 0.5 ? accentOrangeGlow : obsidianSteel)
          r.position.x = x
          dumbbell.add(r)
        }

        // Helper to build one calibrated Olympic weight side
        const buildSide = (sign: 1 | -1) => {
          const side = new THREE.Group()

          // Inner locking collar
          const collarGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 32))
          collarGeo.rotateZ(Math.PI / 2)
          const collar = new THREE.Mesh(collarGeo, chromeShaft)
          collar.position.x = sign * 0.92
          side.add(collar)

          // Calibrated plate stack (3 stepped plates per side)
          const plates = [
            { x: 1.24, r: 0.94, w: 0.24, mat: obsidianSteel, ringMat: accentRedGlow, ringR: 0.66 },
            { x: 1.54, r: 0.88, w: 0.22, mat: brushedIron, ringMat: accentOrangeGlow, ringR: 0.58 },
            { x: 1.80, r: 0.66, w: 0.16, mat: obsidianSteel, ringMat: chromeShaft, ringR: 0.42 },
          ]

          for (const p of plates) {
            const pGeo = track(new THREE.CylinderGeometry(p.r, p.r, p.w, 12))
            pGeo.rotateZ(Math.PI / 2)
            const mesh = new THREE.Mesh(pGeo, p.mat)
            mesh.position.x = sign * p.x
            side.add(mesh)

            // Beveled metallic lip
            const lipGeo = track(new THREE.TorusGeometry(p.r - 0.02, 0.038, 14, 48))
            lipGeo.rotateY(Math.PI / 2)
            const lipIn = new THREE.Mesh(lipGeo, obsidianSteel)
            lipIn.position.x = sign * (p.x - p.w * 0.46)
            const lipOut = new THREE.Mesh(lipGeo, obsidianSteel)
            lipOut.position.x = sign * (p.x + p.w * 0.46)
            side.add(lipIn, lipOut)

            // Engraved glowing calibration ring
            const grooveGeo = track(new THREE.TorusGeometry(p.ringR, 0.024, 16, 56))
            grooveGeo.rotateY(Math.PI / 2)
            const grooveOut = new THREE.Mesh(grooveGeo, p.ringMat)
            grooveOut.position.x = sign * (p.x + p.w * 0.51)
            side.add(grooveOut)
          }

          // Outer steel hex bolt cap
          const capGeo = track(new THREE.CylinderGeometry(0.19, 0.22, 0.12, 6))
          capGeo.rotateZ(Math.PI / 2)
          const cap = new THREE.Mesh(capGeo, chromeShaft)
          cap.position.x = sign * 1.94
          side.add(cap)

          const coreGlowGeo = track(new THREE.TorusGeometry(0.12, 0.018, 12, 32))
          coreGlowGeo.rotateY(Math.PI / 2)
          const coreGlow = new THREE.Mesh(coreGlowGeo, accentOrangeGlow)
          coreGlow.position.x = sign * 2.005
          side.add(coreGlow)

          return side
        }

        dumbbell.add(buildSide(1), buildSide(-1))

        // Orbiting titanium energy gyroscope rings
        const ring1Geo = track(new THREE.TorusGeometry(2.55, 0.018, 16, 120))
        const ring1 = new THREE.Mesh(ring1Geo, gyroMetal)
        ring1.rotation.set(Math.PI * 0.36, 0.25, 0.1)
        heroGroup.add(ring1)

        const ring2Geo = track(new THREE.TorusGeometry(2.85, 0.012, 16, 120))
        const ring2Mat = track(
          new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xe53935,
            emissiveIntensity: 1.1,
            transparent: true,
            opacity: 0.45,
          }),
        )
        const ring2 = new THREE.Mesh(ring2Geo, ring2Mat)
        ring2.rotation.set(-Math.PI * 0.28, -0.42, 0.3)
        heroGroup.add(ring2)

        // Small glowing orbiting beacon bead on ring2
        const beadGeo = track(new THREE.SphereGeometry(0.055, 16, 16))
        const bead = new THREE.Mesh(beadGeo, accentOrangeGlow)
        ring2.add(bead)

        // Subtle warm floating ember particles
        const particleCount = compact ? 42 : 72
        const positions = new Float32Array(particleCount * 3)
        const speeds = new Float32Array(particleCount)
        for (let i = 0; i < particleCount; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 9
          positions[i * 3 + 1] = (Math.random() - 0.5) * 5.2
          positions[i * 3 + 2] = (Math.random() - 0.5) * 4.5 - 0.6
          speeds[i] = 0.002 + Math.random() * 0.005
        }
        const particleGeo = track(new THREE.BufferGeometry())
        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))

        // Soft circular sprite texture for embers
        const spriteCanvas = document.createElement('canvas')
        spriteCanvas.width = 64
        spriteCanvas.height = 64
        const sctx = spriteCanvas.getContext('2d')
        if (sctx) {
          const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30)
          grad.addColorStop(0, 'rgba(255, 210, 150, 1)')
          grad.addColorStop(0.4, 'rgba(249, 115, 22, 0.65)')
          grad.addColorStop(1, 'rgba(229, 57, 53, 0)')
          sctx.fillStyle = grad
          sctx.fillRect(0, 0, 64, 64)
        }
        const spriteTex = track(new THREE.CanvasTexture(spriteCanvas))
        const particleMat = track(
          new THREE.PointsMaterial({
            map: spriteTex,
            size: compact ? 0.14 : 0.17,
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        )
        const particles = new THREE.Points(particleGeo, particleMat)
        scene.add(particles)

        // Smooth interactive drag + hover parallax
        let targetRotX = 0.18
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
            targetRotY += dx * 0.0085
            targetRotX = Math.max(-0.85, Math.min(0.85, targetRotX + dy * 0.006))
          } else {
            const rect = container.getBoundingClientRect()
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
            const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
            targetRotY = -0.35 + nx * 0.36
            targetRotX = 0.18 + ny * 0.22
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

          if (!isDragging) autoSpinOffset += 0.0038

          heroGroup.rotation.y += (targetRotY + Math.sin(t * 0.42) * 0.14 + autoSpinOffset * 0.35 - heroGroup.rotation.y) * 0.06
          heroGroup.rotation.x += (targetRotX + Math.cos(t * 0.5) * 0.05 - heroGroup.rotation.x) * 0.06
          heroGroup.position.y = Math.sin(t * 1.15) * 0.11

          ring1.rotation.z = t * 0.22
          ring2.rotation.z = -t * 0.31
          bead.position.set(Math.cos(t * 1.4) * 2.85, Math.sin(t * 1.4) * 2.85, 0)

          // Move floating embers gently upward
          const posAttr = particleGeo.getAttribute('position') as {
            array: Float32Array
            needsUpdate: boolean
          }
          for (let i = 0; i < particleCount; i++) {
            let y = posAttr.array[i * 3 + 1] + speeds[i]
            if (y > 2.7) y = -2.7
            posAttr.array[i * 3 + 1] = y
          }
          posAttr.needsUpdate = true

          // Subtle dynamic rim light breathing
          crimsonRim.intensity = 20 + Math.sin(t * 1.6) * 4
          amberFill.intensity = 17 + Math.cos(t * 1.3) * 3.5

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
  }, [compact])

  if (fallback) {
    return (
      <div className={`relative overflow-hidden ${className}`}>
        <img
          src="/images/hero-gym.jpg"
          alt="StarkGym صالة تدريب حديثة"
          className="h-full w-full object-cover opacity-75"
        />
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
