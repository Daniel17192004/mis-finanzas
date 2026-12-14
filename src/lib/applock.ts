/** Tiempo en segundo plano tras el cual la app vuelve a pedir Face ID. */
export const LOCK_GRACE_MS = 60_000

/** Minutos sin tocar la app (estando abierta) tras los cuales se bloquea, como en las apps del banco. */
export const IDLE_LOCK_MS = 5 * 60_000

export function shouldLockIdle(lastInteraction: number, now: number, idleMs = IDLE_LOCK_MS): boolean {
  return now - lastInteraction >= idleMs
}

/** ¿Hay que bloquear al volver a la app? */
export function shouldLockOnReturn(hiddenAt: number | null, now: number, graceMs = LOCK_GRACE_MS): boolean {
  if (hiddenAt === null) return false
  return now - hiddenAt >= graceMs
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlToBytes(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

/** Mensaje en español para los errores de Face ID / WebAuthn. */
export function biometricErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'AbortError') return 'Se canceló o no se reconoció tu cara. Inténtalo de nuevo.'
  if (name === 'InvalidStateError') return 'Este teléfono ya tiene Face ID configurado para la app.'
  if (name === 'NotSupportedError' || name === 'SecurityError') return 'Este teléfono o navegador no permite usar Face ID aquí.'
  return 'No se pudo usar Face ID. Inténtalo de nuevo.'
}
