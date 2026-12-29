import { useEffect, useState } from 'react'

const LITE_MODE_KEY = 'starkgym_lite_mode_v1'

export function detectPreferLiteMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const saved = window.localStorage.getItem(LITE_MODE_KEY)
    if (saved === 'true') return true
    if (saved === 'false') return false
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2
    return Boolean(reduced || lowCores)
  } catch {
    return false
  }
}

export function setLiteModePreference(enabled: boolean): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(LITE_MODE_KEY, enabled ? 'true' : 'false')
  window.dispatchEvent(new CustomEvent('starkgym-lite-mode', { detail: enabled }))
}

export function useLiteMode(): [boolean, (val: boolean) => void] {
  const [lite, setLite] = useState<boolean>(false)

  useEffect(() => {
    setLite(detectPreferLiteMode())
    const handler = (e: Event) => {
      const custom = e as CustomEvent<boolean>
      setLite(Boolean(custom.detail))
    }
    window.addEventListener('starkgym-lite-mode', handler)
    return () => window.removeEventListener('starkgym-lite-mode', handler)
  }, [])

  const update = (val: boolean) => {
    setLite(val)
    setLiteModePreference(val)
  }

  return [lite, update]
}
