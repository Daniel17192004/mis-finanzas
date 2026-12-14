import { useEffect } from 'react'
import type { Theme } from '../db/schema'

/** Aplica el tema (claro / oscuro / según el sistema) a la página. */
export function useApplyTheme(theme: Theme | undefined): void {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || ((theme ?? 'system') === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      const color = dark ? '#0f172a' : '#f8fafc'
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color))
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}
