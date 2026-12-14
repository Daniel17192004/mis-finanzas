import { describe, expect, it } from 'vitest'
import { addMonths, dateInMonth, lastNMonths, monthLabel, shortDate } from './months'
import { validateAmount, validateDate, validateDay, validateRate, validateText } from './validation'
import { centsForCsv, escapeCsvCell, toCsv } from './csv'

describe('meses', () => {
  it('suma y resta meses cruzando años', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-03', 25)).toBe('2028-04')
  })
  it('últimos 6 meses', () => {
    expect(lastNMonths('2026-02', 6)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02'])
  })
  it('ajusta el día a meses cortos', () => {
    expect(dateInMonth('2026-02', 31)).toBe('2026-02-28')
    expect(dateInMonth('2028-02', 31)).toBe('2028-02-29')
    expect(dateInMonth('2026-12', 5)).toBe('2026-12-05')
  })
  it('etiquetas en español', () => {
    expect(monthLabel('2026-12')).toBe('diciembre 2026')
    expect(shortDate('2026-12-14')).toBe('14 dic')
  })
})

describe('validación de formularios', () => {
  it('monto obligatorio, positivo y numérico', () => {
    expect(validateAmount('')).toEqual({ ok: false, error: 'El monto es obligatorio.' })
    expect(validateAmount('-5')).toEqual({ ok: false, error: 'El monto no puede ser negativo.' })
    expect(validateAmount('0')).toEqual({ ok: false, error: 'El monto debe ser mayor a $0.' })
    expect(validateAmount('abc').ok).toBe(false)
    expect(validateAmount('12,50')).toEqual({ ok: true, value: 1250 })
    expect(validateAmount('0', { allowZero: true })).toEqual({ ok: true, value: 0 })
  })
  it('texto obligatorio', () => {
    expect(validateText('   ', 'El concepto')).toEqual({ ok: false, error: 'El concepto es obligatorio.' })
    expect(validateText(' Luz ', 'El concepto')).toEqual({ ok: true, value: 'Luz' })
  })
  it('tasa anual', () => {
    expect(validateRate('16,5')).toEqual({ ok: true, value: 16.5 })
    expect(validateRate('0')).toEqual({ ok: true, value: 0 })
    expect(validateRate('-1').ok).toBe(false)
    expect(validateRate('').ok).toBe(false)
    expect(validateRate('150').ok).toBe(false)
  })
  it('fecha y día', () => {
    expect(validateDate('2026-02-30').ok).toBe(false)
    expect(validateDate('2026-12-14')).toEqual({ ok: true, value: '2026-12-14' })
    expect(validateDay('0').ok).toBe(false)
    expect(validateDay('15')).toEqual({ ok: true, value: 15 })
  })
})

describe('CSV', () => {
  it('escapa celdas con separador, comillas y saltos de línea', () => {
    expect(escapeCsvCell('Luz; agua')).toBe('"Luz; agua"')
    expect(escapeCsvCell('Dijo "hola"')).toBe('"Dijo ""hola"""')
    expect(escapeCsvCell('normal')).toBe('normal')
  })
  it('montos con coma decimal', () => {
    expect(centsForCsv(123456)).toBe('1234,56')
    expect(centsForCsv(-5)).toBe('-0,05')
  })
  it('genera CSV con BOM y ;', () => {
    expect(toCsv(['a', 'b'], [[1, 'x;y']])).toBe('\uFEFFa;b\r\n1;"x;y"\r\n')
  })
})
