import { createContext, useContext } from 'react'
import type { Tab } from './BottomNav'

/**
 * Navegación tipo app del banco: cada pestaña tiene una pantalla principal (menú)
 * y subpantallas que se abren encima con "← Atrás". La ruta va en la dirección: #plan/metas.
 */
export interface Nav {
  tab: Tab
  sub: string | null
  /** Abre una subpantalla de la pestaña actual (o de otra). */
  open: (sub: string, tab?: Tab) => void
  /** Vuelve a la pantalla principal de la pestaña. */
  back: () => void
  /** Cambia de pestaña (pantalla principal). */
  goTo: (t: Tab) => void
}

export const NavContext = createContext<Nav | null>(null)

export function useNav(): Nav {
  const n = useContext(NavContext)
  if (!n) throw new Error('useNav fuera de NavContext')
  return n
}
