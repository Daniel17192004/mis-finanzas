import { describe, expect, it } from 'vitest'
import { base64UrlToBytes, biometricErrorMessage, bytesToBase64Url, shouldLockOnReturn } from './applock'

describe('bloqueo con Face ID', () => {
  it('bloquea solo si estuvo en segundo plano 1 minuto o más', () => {
    expect(shouldLockOnReturn(null, 1000)).toBe(false)
    expect(shouldLockOnReturn(0, 59_999)).toBe(false)
    expect(shouldLockOnReturn(0, 60_000)).toBe(true)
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
