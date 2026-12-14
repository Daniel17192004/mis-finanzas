import { describe, expect, it } from 'vitest'
import { diagnose, iessContributionCents, recommendedEmergencyMonths, type AdvisorInput } from './advisor'

const daniel: AdvisorInput = {
  netCents: 76740,
  fixedNeedsCents: 14600,
  fixedWantsCents: 1000,
  debts: [],
  emergencySavedCents: 0,
  dependents: 0,
  incomeType: 'fijo',
  goal: 'deudas',
}

describe('IESS', () => {
  it('aporte personal general 9,45 %', () => {
    expect(iessContributionCents(84300)).toBe(7966)
    expect(iessContributionCents(84300, 8.97)).toBe(7562)
  })
})

describe('fondo recomendado', () => {
  it('3 meses con ingreso fijo y sin dependientes; 6 si no', () => {
    expect(recommendedEmergencyMonths('fijo', 0)).toBe(3)
    expect(recommendedEmergencyMonths('variable', 0)).toBe(6)
    expect(recommendedEmergencyMonths('fijo', 2)).toBe(6)
  })
})

describe('diagnose', () => {
  it('calcula lo libre y pide un colchón si no hay ahorro', () => {
    const d = diagnose(daniel)
    expect(d.freeCents).toBe(76740 - 15600)
    expect(d.emergencyTargetCents).toBe(43800)
    expect(d.steps[0].id).toBe('mini-fondo')
    expect(d.steps[0].title).toBe('Junta un colchón de $146,00')
    expect(d.level).toBe('solida')
  })

  it('con deudas caras recomienda atacarlas y reparte el dinero libre', () => {
    const d = diagnose({
      ...daniel,
      emergencySavedCents: 20000,
      debts: [
        { id: 1, creditor: 'Tarjeta', balanceCents: 20000, minPaymentCents: 2500, annualRatePct: 24 },
        { id: 2, creditor: 'Almacén', balanceCents: 50000, minPaymentCents: 2000, annualRatePct: 0 },
      ],
    })
    expect(d.minPaymentsCents).toBe(4500)
    expect(d.freeCents).toBe(76740 - 15600 - 4500)
    const step = d.steps.find((s) => s.id === 'deudas')!
    expect(step.title).toBe('Ataca primero Tarjeta')
    expect(step.priority).toBe('importante')
    expect(d.suggestedDebtExtraCents).toBeGreaterThan(0)
    expect(d.suggestedDebtExtraCents % 500).toBe(0)
    // nunca sugiere repartir más de lo que queda libre
    expect(d.suggestedDebtExtraCents + d.suggestedSavingCents).toBeLessThanOrEqual(d.freeCents)
  })

  it('déficit: lo marca como urgente y baja el puntaje', () => {
    const d = diagnose({ ...daniel, fixedNeedsCents: 80000 })
    expect(d.freeCents).toBeLessThan(0)
    expect(d.steps[0]).toMatchObject({ id: 'deficit', priority: 'urgente', title: 'Te faltan $42,60 cada mes' })
    expect(d.level === 'riesgo' || d.level === 'critica').toBe(true)
  })

  it('detecta una deuda cuya cuota no cubre el interés', () => {
    const d = diagnose({ ...daniel, debts: [{ id: 'b', creditor: 'Banco', balanceCents: 100000, minPaymentCents: 1000, annualRatePct: 24 }] })
    expect(d.steps.some((s) => s.id === 'interes-b' && s.priority === 'urgente')).toBe(true)
  })

  it('cuotas por encima del 36 % del ingreso', () => {
    const d = diagnose({ ...daniel, debts: [{ id: 1, creditor: 'Préstamo', balanceCents: 900000, minPaymentCents: 30000, annualRatePct: 12 }] })
    expect(d.debtRatio).toBeCloseTo(30000 / 76740)
    expect(d.steps.some((s) => s.id === 'ratio')).toBe(true)
  })

  it('sin deudas y con fondo completo sugiere invertir', () => {
    const d = diagnose({ ...daniel, emergencySavedCents: 50000 })
    expect(d.steps.some((s) => s.id === 'invertir')).toBe(true)
    expect(d.suggestedDebtExtraCents).toBe(0)
    expect(d.score).toBe(100)
  })

  it('sin ingreso pide registrarlo', () => {
    expect(diagnose({ ...daniel, netCents: 0 }).steps[0].id).toBe('ingreso')
  })
})
