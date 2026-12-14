import { describe, expect, it } from 'vitest'
import { emergencyProgress, emergencyTargetCents, essentialMonthlyCents } from './emergency'

describe('fondo de emergencia', () => {
  it('sin historial usa los gastos fijos de necesidad ($146 del usuario)', () => {
    expect(essentialMonthlyCents([], 14600)).toBe(14600)
  })
  it('con historial usa el promedio de los meses con datos (máx. 3)', () => {
    expect(essentialMonthlyCents([0, 20000, 22000], 14600)).toBe(21000)
    expect(essentialMonthlyCents([99999, 20000, 22000, 24000], 14600)).toBe(22000)
  })
  it('nunca baja de los gastos fijos', () => {
    expect(essentialMonthlyCents([10000], 14600)).toBe(14600)
  })
  it('meta por defecto: 3 meses', () => {
    expect(emergencyTargetCents(14600, 3)).toBe(43800)
    expect(emergencyTargetCents(14600, 0)).toBe(0)
  })
  it('progreso y meses para llegar', () => {
    const p = emergencyProgress(10000, 43800, 5000)
    expect(p.remainingCents).toBe(33800)
    expect(p.monthsToGoal).toBe(7)
    expect(p.ratio).toBeCloseTo(10000 / 43800)
    expect(p.done).toBe(false)
  })
  it('meta cumplida', () => {
    const p = emergencyProgress(50000, 43800)
    expect(p.done).toBe(true)
    expect(p.ratio).toBe(1)
    expect(p.remainingCents).toBe(0)
    expect(p.monthsToGoal).toBe(0)
  })
  it('sin aporte mensual no se puede estimar el tiempo', () => {
    expect(emergencyProgress(0, 43800, 0).monthsToGoal).toBeNull()
  })
})
