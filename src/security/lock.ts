import { useSyncExternalStore } from 'react'
import { shouldLockIdle, shouldLockOnReturn } from '../lib/applock'
import { checkVerifier, createVerifier, type PasswordVerifier } from '../lib/passwordVerifier'

const FACE_KEY = 'mf-lock'
const PW_KEY = 'mf-pw'
const AUTOLOCK_KEY = 'mf-autolock'
const SESSION_KEY = 'mf-auth'

export interface LockConfig {
  credId: string
}

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

export function getLockConfig(): LockConfig | null {
  const v = readJson<LockConfig>(FACE_KEY)
  return v && typeof v.credId === 'string' ? v : null
}

const hasSession = () => localStorage.getItem(SESSION_KEY) !== null
export const autolockOn = () => localStorage.getItem(AUTOLOCK_KEY) !== 'off'

/** La app se bloquea si hay Face ID activado, o si hay una cuenta con sesión y el bloqueo con contraseña está activo. */
export function lockEnabled(): boolean {
  return getLockConfig() !== null || (hasSession() && autolockOn())
}

/**
 * Al volver de dar permiso a Gmail la app se recarga. Si la persona salió a Google
 * con la app ya desbloqueada (hace menos de 10 minutos) y la dirección trae la
 * respuesta de Google, no se le vuelve a pedir Face ID. La marca es de un solo uso.
 */
function returningFromGmail(): boolean {
  if (typeof localStorage === 'undefined') return false
  const at = Number(localStorage.getItem('olivo-gmail-pass'))
  localStorage.removeItem('olivo-gmail-pass')
  const fromGoogle = /(^|&)(access_token|error)=/.test(window.location.hash.slice(1))
  return fromGoogle && at > 0 && Date.now() - at < 10 * 60 * 1000
}

// Al abrir la app (después de cerrarla por completo) empieza bloqueada.
let locked = typeof localStorage !== 'undefined' && lockEnabled() && !returningFromGmail()
let version = 0
const listeners = new Set<() => void>()
const emit = () => {
  version++
  listeners.forEach((l) => l())
}

export function setLockConfig(c: LockConfig | null): void {
  if (c) localStorage.setItem(FACE_KEY, JSON.stringify(c))
  else localStorage.removeItem(FACE_KEY)
  emit()
}

export function setAutolock(on: boolean): void {
  localStorage.setItem(AUTOLOCK_KEY, on ? 'on' : 'off')
  emit()
}

export function unlockApp(): void {
  locked = false
  emit()
}

/** Guarda la huella de la contraseña al iniciar sesión (para desbloquear sin internet). */
export async function rememberPassword(password: string): Promise<void> {
  localStorage.setItem(PW_KEY, JSON.stringify(await createVerifier(password)))
}

export async function checkLocalPassword(password: string): Promise<boolean | null> {
  const v = readJson<PasswordVerifier>(PW_KEY)
  if (!v || typeof v.hash !== 'string') return null
  return checkVerifier(password, v)
}

/** Al cerrar sesión se borra todo lo del bloqueo de este teléfono. */
export function clearLockData(): void {
  localStorage.removeItem(FACE_KEY)
  localStorage.removeItem(PW_KEY)
  localStorage.removeItem(AUTOLOCK_KEY)
  locked = false
  emit()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** true mientras la app esté bloqueada. */
export function useLocked(): boolean {
  return useSyncExternalStore(subscribe, () => locked)
}

/** Se vuelve a leer cuando cambia la configuración del bloqueo. */
export function useLockVersion(): number {
  return useSyncExternalStore(subscribe, () => version)
}

/** true mientras la app está en segundo plano: se tapa la pantalla para que no se vean los montos en el selector de apps. */
let covered = false
export function useCovered(): boolean {
  return useSyncExternalStore(subscribe, () => covered && lockEnabled())
}

function lockNow() {
  if (!locked) {
    locked = true
    emit()
  }
}

let hiddenAt: number | null = null
let lastInteraction = Date.now()
if (typeof document !== 'undefined') {
  const hide = () => {
    hiddenAt ??= Date.now()
    covered = true
    emit()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hide()
    else {
      if (lockEnabled() && shouldLockOnReturn(hiddenAt, Date.now())) lockNow()
      hiddenAt = null
      covered = false
      lastInteraction = Date.now()
      emit()
    }
  })
  window.addEventListener('pagehide', hide)
  // Bloqueo por inactividad (5 minutos sin tocar la app).
  const touch = () => {
    lastInteraction = Date.now()
  }
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'scroll']) window.addEventListener(ev, touch, { passive: true, capture: true })
  setInterval(() => {
    if (document.visibilityState === 'visible' && !locked && lockEnabled() && shouldLockIdle(lastInteraction, Date.now())) lockNow()
  }, 15_000)
}
