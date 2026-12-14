import { describe, expect, it } from 'vitest'
import { authErrorMessage, displayName, emailToUsername, usernameToEmail, validatePassword, validateUsername } from './account'
import { decideSync, EMPTY_SYNC_STATE, hashText, parseSyncState, type SyncState } from './sync'

describe('usuario y contraseña', () => {
  it('normaliza y valida el usuario', () => {
    expect(validateUsername('  Ana.Perez ')).toEqual({ ok: true, value: 'ana.perez' })
    expect(validateUsername('')).toMatchObject({ ok: false, error: 'El usuario es obligatorio.' })
    expect(validateUsername('ab')).toMatchObject({ ok: false })
    expect(validateUsername('ana perez')).toMatchObject({ ok: false })
    expect(validateUsername('añita')).toMatchObject({ ok: false })
    expect(validateUsername('_ana')).toMatchObject({ ok: false })
  })
  it('valida la contraseña', () => {
    expect(validatePassword('1234567')).toMatchObject({ ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' })
    expect(validatePassword('12345678')).toEqual({ ok: true, value: '12345678' })
  })
  it('convierte usuario a correo interno y de vuelta', () => {
    expect(usernameToEmail('Ana')).toBe('ana@usuarios.misfinanzas.app')
    expect(emailToUsername('ana@usuarios.misfinanzas.app')).toBe('ana')
    expect(emailToUsername('otra@correo.com')).toBe('otra@correo.com')
  })
  it('traduce errores', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('Usuario o contraseña incorrectos.')
    expect(authErrorMessage({ code: 'user_already_exists' })).toBe('Ese usuario ya existe. Elige otro.')
    expect(authErrorMessage({ message: 'Failed to fetch' })).toMatch(/Sin conexión/)
    expect(authErrorMessage({ status: 429 })).toMatch(/Demasiados intentos/)
  })
})

describe('sincronización', () => {
  const T1 = '2026-12-14T10:00:00.000Z'
  const T2 = '2026-12-14T12:00:00.000Z'
  const mine = (p: Partial<SyncState>): SyncState => ({ ...EMPTY_SYNC_STATE, owner: 'u1', lastSyncedAt: T1, ...p })

  it('primer inicio de sesión: sube lo del teléfono si la nube está vacía, si no baja', () => {
    expect(decideSync(EMPTY_SYNC_STATE, 'u1', null)).toBe('push')
    expect(decideSync(EMPTY_SYNC_STATE, 'u1', T1)).toBe('pull')
  })
  it('datos de otra persona en el teléfono: se borran', () => {
    expect(decideSync(mine({ owner: 'u2' }), 'u1', T1)).toBe('reset-pull')
    expect(decideSync(mine({ owner: 'u2' }), 'u1', null)).toBe('reset')
  })
  it('mismo usuario', () => {
    expect(decideSync(mine({}), 'u1', T1)).toBe('none')
    expect(decideSync(mine({ dirtyAt: Date.parse(T1) + 1 }), 'u1', T1)).toBe('push')
    expect(decideSync(mine({}), 'u1', T2)).toBe('pull')
    expect(decideSync(mine({}), 'u1', null)).toBe('push')
  })
  it('cambios en los dos lados: gana el más reciente', () => {
    expect(decideSync(mine({ dirtyAt: Date.parse(T2) + 5 }), 'u1', T2)).toBe('push')
    expect(decideSync(mine({ dirtyAt: Date.parse(T1) + 5 }), 'u1', T2)).toBe('pull')
  })
  it('huella y estado guardado', () => {
    expect(hashText('abc')).toBe(hashText('abc'))
    expect(hashText('abc')).not.toBe(hashText('abd'))
    expect(parseSyncState(null)).toEqual(EMPTY_SYNC_STATE)
    expect(parseSyncState('{roto')).toEqual(EMPTY_SYNC_STATE)
    expect(parseSyncState(JSON.stringify(mine({ dirtyAt: 5 })))).toEqual(mine({ dirtyAt: 5 }))
  })
})

describe('displayName', () => {
  it('pone en mayúscula la primera letra de cada palabra', () => {
    expect(displayName('daniel')).toBe('Daniel')
    expect(displayName('maria')).toBe('Maria')
    expect(displayName('  maria   jose ')).toBe('Maria Jose')
    expect(displayName('juan_perez.2')).toBe('Juan Perez 2')
    expect(displayName('ñusta')).toBe('Ñusta')
    expect(displayName('María')).toBe('María')
    expect(displayName(undefined)).toBe('')
  })
})
