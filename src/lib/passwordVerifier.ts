import { base64UrlToBytes, bytesToBase64Url } from './applock'

/** Huella de la contraseña (PBKDF2-SHA256) para desbloquear la app sin internet. Nunca se guarda la contraseña. */
export interface PasswordVerifier {
  salt: string
  hash: string
  iterations: number
}

const ITERATIONS = 150_000

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)
  return bytesToBase64Url(new Uint8Array(bits))
}

export async function createVerifier(password: string, iterations = ITERATIONS): Promise<PasswordVerifier> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { salt: bytesToBase64Url(salt), hash: await derive(password, salt, iterations), iterations }
}

export async function checkVerifier(password: string, v: PasswordVerifier): Promise<boolean> {
  const got = await derive(password, base64UrlToBytes(v.salt), v.iterations)
  if (got.length !== v.hash.length) return false
  let diff = 0
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ v.hash.charCodeAt(i)
  return diff === 0
}
