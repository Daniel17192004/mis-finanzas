import { describe, expect, it } from 'vitest'
import { centsToInput, formatMoney, formatPercent, parseMoney, percentOf } from './money'

describe('formatMoney', () => {
  it('usa formato es-EC: punto para miles y coma para decimales', () => {
    expect(formatMoney(123456)).toBe('$1.234,56')
    expect(formatMoney(76740)).toBe('$767,40')
    expect(formatMoney(0)).toBe('$0,00')
    expect(formatMoney(5)).toBe('$0,05')
    expect(formatMoney(100000000)).toBe('$1.000.000,00')
  })
  it('muestra negativos con signo adelante', () => {
    expect(formatMoney(-1200)).toBe('-$12,00')
  })
  it('puede omitir decimales', () => {
    expect(formatMoney(123456, { decimals: false })).toBe('$1.235')
  })
})

describe('parseMoney', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12,50', 1250],
    ['0,05', 5],
    [',5', 50],
    ['1.234,56', 123456],
    ['1234.56', 123456],
    ['1,234.56', 123456],
    ['$ 1.234', 123400],
    ['1.234.567', 123456700],
    ['767,40', 76740],
    ['  30 ', 3000],
    ['-12', -1200],
  ])('"%s" -> %i centavos', (input, cents) => {
    expect(parseMoney(input)).toBe(cents)
  })
  it.each(['', 'abc', '12,345', '1,2,3', '12.3.4', '1.23.456', '$', '1e5', '12a'])('rechaza "%s"', (input) => {
    expect(parseMoney(input)).toBeNull()
  })
  it('no tiene errores de punto flotante', () => {
    expect(parseMoney('0,29')).toBe(29)
    expect(parseMoney('1,13')).toBe(113)
  })
})

describe('otros', () => {
  it('centsToInput', () => {
    expect(centsToInput(76740)).toBe('767,40')
    expect(centsToInput(5)).toBe('0,05')
  })
  it('formatPercent', () => {
    expect(formatPercent(0.853)).toBe('85 %')
    expect(formatPercent(0.8567, 1)).toBe('85,7 %')
  })
  it('percentOf redondea al centavo', () => {
    expect(percentOf(76740, 70)).toBe(53718)
    expect(percentOf(333, 50)).toBe(167)
  })
})
