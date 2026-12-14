import { describe, expect, it } from 'vitest'
import { computeNetIncome } from './income'

describe('computeNetIncome', () => {
  it('calcula el neto del usuario: $843 − $75,60 de IESS = $767,40', () => {
    const r = computeNetIncome(84300, [{ amountCents: 7560 }])
    expect(r.netCents).toBe(76740)
    expect(r.deductionsCents).toBe(7560)
    expect(r.extrasCents).toBe(0)
  })
  it('suma ingresos extra y varios descuentos', () => {
    const r = computeNetIncome(84300, [{ amountCents: 7560 }, { amountCents: 1000 }], [{ amountCents: 5000 }, { amountCents: 2550 }])
    expect(r.netCents).toBe(84300 - 8560 + 7550)
  })
  it('sin descuentos el neto es el bruto', () => {
    expect(computeNetIncome(50000, []).netCents).toBe(50000)
  })
})
