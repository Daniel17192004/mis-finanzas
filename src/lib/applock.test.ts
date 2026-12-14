import { describe, expect, it } from 'vitest'
import { base64UrlToBytes, biometricErrorMessage, bytesToBase64Url, shouldLockIdle, shouldLockOnReturn } from './applock'

describe('bloqueo con Face ID', () => {
  it('bloquea solo si estuvo en segundo plano 1 minuto o más', () => {
    expect(shouldLockOnReturn(null, 1000)).toBe(false)
    expect(shouldLockOnReturn(0, 59_999)).toBe(false)
    expect(shouldLockOnReturn(0, 60_000)).toBe(true)
  })
  it('bloquea tras 5 minutos sin tocar la app', () => {
    expect(shouldLockIdle(0, 4 * 60_000)).toBe(false)
    expect(shouldLockIdle(0, 5 * 60_000)).toBe(true)
  })
  it('convierte el id de la credencial ida y vuelta', () => {
    const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255, 62, 63])
    const text = bytesToBase64Url(bytes)
    expect(text).not.toMatch(/[+/=]/)
    expect(Array.from(base64UrlToBytes(text))).toEqual(Array.from(bytes))
  })
  it('mensajes de error en español', () => {
    expect(biometricErrorMessage({ name: 'NotAllowedError' })).toMatch(/Se canceló/)
    expect(biometricErrorMessage(new Error('x'))).toMatch(/No se pudo usar Face ID/)
  })
})

describe('contraseña para desbloquear sin internet', async () => {
  const { createVerifier, checkVerifier } = await import('./passwordVerifier')
  it('acepta la contraseña correcta y rechaza otras', async () => {
    const v = await createVerifier('daniel1919', 1000)
    expect(v.hash).not.toContain('daniel1919')
    expect(await checkVerifier('daniel1919', v)).toBe(true)
    expect(await checkVerifier('daniel1918', v)).toBe(false)
    expect(await checkVerifier('', v)).toBe(false)
  })
  it('cada huella usa una sal distinta', async () => {
    const [a, b] = await Promise.all([createVerifier('x', 1000), createVerifier('x', 1000)])
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
  })
})
