import type { Result } from './validation'

/** Dominio interno: las cuentas usan usuario + contraseña; Supabase necesita un correo, así que se arma uno ficticio. */
export const USER_EMAIL_DOMAIN = 'usuarios.misfinanzas.app'

export function normalizeUsername(text: string): string {
  return text.trim().toLowerCase()
}

export function validateUsername(text: string): Result<string> {
  const u = normalizeUsername(text)
  if (u === '') return { ok: false, error: 'El usuario es obligatorio.' }
  if (u.length < 3) return { ok: false, error: 'El usuario debe tener al menos 3 caracteres.' }
  if (u.length > 30) return { ok: false, error: 'El usuario puede tener máximo 30 caracteres.' }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(u)) {
    return { ok: false, error: 'Usa solo letras sin tildes, números, punto, guion o guion bajo (sin espacios).' }
  }
  return { ok: true, value: u }
}

export function validatePassword(text: string): Result<string> {
  if (text === '') return { ok: false, error: 'La contraseña es obligatoria.' }
  if (text.length < 8) return { ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' }
  if (text.length > 72) return { ok: false, error: 'La contraseña puede tener máximo 72 caracteres.' }
  return { ok: true, value: text }
}

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${USER_EMAIL_DOMAIN}`
}

export function emailToUsername(email: string | undefined | null): string {
  if (!email) return ''
  const [user, domain] = email.split('@')
  return domain === USER_EMAIL_DOMAIN ? user : email
}

/**
 * Nombre para mostrar: primera letra de cada palabra en mayúscula ("daniel" → "Daniel",
 * "maria jose" → "Maria Jose", "juan_perez" → "Juan Perez"). Lo demás se deja como se escribió.
 */
export function displayName(name: string | undefined | null): string {
  return (name ?? '')
    .trim()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toLocaleUpperCase('es') + w.slice(1) : w))
    .join(' ')
}

/** Traduce los errores de Supabase Auth a mensajes claros en español. */
export function authErrorMessage(err: { code?: string; message?: string; status?: number } | null | undefined): string {
  const code = err?.code ?? ''
  const msg = (err?.message ?? '').toLowerCase()
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) return 'Usuario o contraseña incorrectos.'
  if (code === 'user_already_exists' || code === 'email_exists' || msg.includes('already registered')) return 'Ese usuario ya existe. Elige otro.'
  if (code === 'weak_password') return 'La contraseña es muy débil. Usa una más larga, con letras y números.'
  if (code === 'email_not_confirmed') return 'La cuenta todavía no está activada. Avísale a quien administra la app.'
  if (code === 'signup_disabled') return 'Por ahora no se pueden crear cuentas nuevas.'
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || err?.status === 429) {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
  }
  if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed')) {
    return 'Sin conexión a internet. Conéctate e inténtalo de nuevo.'
  }
  return 'No se pudo completar. Inténtalo de nuevo.'
}
