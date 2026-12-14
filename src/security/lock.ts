import { useSyncExternalStore } from 'react'
import { shouldLockOnReturn } from '../lib/applock'

const KEY = 'mf-lock'

export interface LockConfig {
  credId: string
}

export function getLockConfig(): LockConfig | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LockConfig | null
    return v && typeof v.credId === 'string' ? v : null
  } catch {
    return null
  }
}

let locked = getLockConfig() !== null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function setLockConfig(c: LockConfig | null): void {
  if (c) localStorage.setItem(KEY, JSON.stringify(c))
  else localStorage.removeItem(KEY)
  if (!c) locked = false
  emit()
}

export function unlockApp(): void {
  locked = false
  emit()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** true mientras la app esté bloqueada esperando Face ID. */
export function useLocked(): boolean {
  return useSyncExternalStore(subscribe, () => locked)
}

export function useLockEnabled(): boolean {
  return useSyncExternalStore(subscribe, () => getLockConfig() !== null)
}

let hiddenAt: number | null = null
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now()
    else {
      if (getLockConfig() && shouldLockOnReturn(hiddenAt, Date.now())) {
        locked = true
        emit()
      }
      hiddenAt = null
    }
  })
}
