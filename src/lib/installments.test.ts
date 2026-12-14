import { describe, expect, it } from 'vitest'
import {
  committedByMonth,
  cuotaForMonth,
  cuotaLevel,
  freeOfInstallmentsMonth,
  installmentCost,
  installmentSchedule,
  installmentStatus,
  monthsBetween,
} from './installments'

describe('cuotas de compras diferidas', () => {
  it('sin intereses reparte exacto, sin perder centavos', () => {
    const s = installmentSchedule(10000, 3, 0)
    expect(s).toEqual([3334, 3333, 3333])
    expect(s.reduce((a, c) => a + c, 0)).toBe(10000)
    expect(installmentCost(120000, 12, 0)).toEqual({ monthlyCents: 10000, totalPaidCents: 120000, interestCents: 0 })
  })
  it('con intereses usa cuota fija y cierra en cero', () => {
    // $1.000 a 12 meses al 16 % anual: cuota ≈ $90,73
    const s = installmentSchedule(100000, 12, 16)
    expect(s[0]).toBe(9073)
    expect(s.slice(0, 11).every((c) => c === 9073)).toBe(true)
    expect(Math.abs(s[11] - 9073)).toBeLessThanOrEqual(5)
    const c = installmentCost(100000, 12, 16)
    expect(c.interestCents).toBeGreaterThan(8800)
    expect(c.interestCents).toBeLessThan(8900)
  })
  it('una sola cuota y montos raros no fallan', () => {
    expect(installmentSchedule(5000, 1, 0)).toEqual([5000])
    expect(installmentSchedule(5000, 1, 20)[0]).toBe(5083)
    expect(installmentSchedule(0, 3, 10)).toEqual([0, 0, 0])
  })
  it('sabe qué cuota toca cada mes', () => {
    const p = { totalCents: 60000, months: 6, ratePct: 0, firstMonth: '2026-11' }
    expect(monthsBetween('2026-11', '2027-02')).toBe(3)
    expect(cuotaForMonth(p, '2026-10')).toBeNull()
    expect(cuotaForMonth(p, '2026-11')).toEqual({ index: 1, cents: 10000 })
    expect(cuotaForMonth(p, '2027-04')).toEqual({ index: 6, cents: 10000 })
    expect(cuotaForMonth(p, '2027-05')).toBeNull()
  })
  it('estado: cuánto falta contando este mes', () => {
    const p = { totalCents: 60000, months: 6, ratePct: 0, firstMonth: '2026-11' }
    expect(installmentStatus(p, '2026-12')).toEqual({ remainingCount: 5, remainingCents: 50000, thisMonthCents: 10000, done: false })
    expect(installmentStatus(p, '2026-09').remainingCount).toBe(6)
    expect(installmentStatus(p, '2027-05')).toEqual({ remainingCount: 0, remainingCents: 0, thisMonthCents: 0, done: true })
  })
  it('meses comprometidos y cuándo quedas libre de cuotas', () => {
    const list = [
      { totalCents: 30000, months: 3, ratePct: 0, firstMonth: '2026-12' },
      { totalCents: 12000, months: 12, ratePct: 0, firstMonth: '2026-06' },
      { totalCents: 5000, months: 2, ratePct: 0, firstMonth: '2026-01' },
    ]
    const c = committedByMonth(list, '2026-12', 4)
    expect(c).toEqual([
      { month: '2026-12', cents: 11000 },
      { month: '2027-01', cents: 11000 },
      { month: '2027-02', cents: 11000 },
      { month: '2027-03', cents: 1000 },
    ])
    expect(freeOfInstallmentsMonth(list, '2026-12')).toBe('2027-05')
    expect(freeOfInstallmentsMonth([list[2]], '2026-12')).toBeNull()
  })
  it('nivel de peso de las cuotas frente al sueldo', () => {
    expect(cuotaLevel(0, 0)).toBe('ok')
    expect(cuotaLevel(10000, 100000)).toBe('ok')
    expect(cuotaLevel(15000, 100000)).toBe('cuidado')
    expect(cuotaLevel(25000, 100000)).toBe('peligro')
    expect(cuotaLevel(100, 0)).toBe('peligro')
  })
})
