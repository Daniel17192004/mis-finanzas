import { describe, expect, it } from 'vitest'
import { compareMonthSummaries, debtOverview, summarizeMonth } from './summary'
import { DEFAULT_RULE } from './types'

const income = { grossCents: 84300, deductions: [{ amountCents: 7560 }] }
const fixed = [
  { category: 'necesidad' as const, amountCents: 14600 },
  { category: 'gusto' as const, amountCents: 1000 },
]

describe('summarizeMonth', () => {
  it('resume el mes inicial del usuario', () => {
    const s = summarizeMonth(income, [], fixed, DEFAULT_RULE)
    expect(s.netCents).toBe(76740)
    expect(s.spentCents).toBe(15600)
    expect(s.availableCents).toBe(61140)
    expect(s.spentRatio).toBeCloseTo(15600 / 76740)
    expect(s.alerts).toEqual([])
  })
  it('los ingresos extra suben el neto y las metas', () => {
    const s = summarizeMonth(income, [{ amountCents: 10000 }], [], DEFAULT_RULE)
    expect(s.netCents).toBe(86740)
    expect(s.budgets.find((b) => b.category === 'gusto')!.targetCents).toBe(17348)
  })
  it('sin ingreso registrado no divide entre cero', () => {
    const s = summarizeMonth(undefined, [], fixed, DEFAULT_RULE)
    expect(s.netCents).toBe(0)
    expect(s.spentRatio).toBe(0)
  })
})

describe('compareMonthSummaries', () => {
  it('compara contra el mes anterior', () => {
    const prev = summarizeMonth(income, [], fixed, DEFAULT_RULE)
    const curr = summarizeMonth(income, [], [...fixed, { category: 'gusto', amountCents: 3000 }], DEFAULT_RULE)
    const c = compareMonthSummaries(curr, prev)
    expect(c.spentDeltaCents).toBe(3000)
    expect(c.byCategory).toEqual({ necesidad: 0, gusto: 3000, deuda_ahorro: 0 })
    expect(c.spentChangeRatio).toBeCloseTo(3000 / 15600)
  })
  it('sin gastos el mes anterior no calcula porcentaje', () => {
    const empty = summarizeMonth(income, [], [], DEFAULT_RULE)
    expect(compareMonthSummaries(empty, empty).spentChangeRatio).toBeNull()
  })
})

describe('debtOverview', () => {
  it('sin deudas', () => {
    expect(debtOverview([], 0, '2026-12')).toMatchObject({ totalCents: 0, freedomMonth: null })
  })
  it('calcula la fecha de libertad', () => {
    // $300 al 0 % pagando $100 → 3 meses → marzo 2027
    const o = debtOverview([{ id: 1, creditor: 'A', balanceCents: 30000, minPaymentCents: 10000, annualRatePct: 0 }], 0, '2026-12')
    expect(o).toMatchObject({ totalCents: 30000, months: 3, freedomMonth: '2027-03', feasible: true })
  })
  it('si no es posible pagarla, no hay fecha', () => {
    const o = debtOverview([{ id: 1, creditor: 'A', balanceCents: 100000, minPaymentCents: 1000, annualRatePct: 24 }], 0, '2026-12')
    expect(o.feasible).toBe(false)
    expect(o.freedomMonth).toBeNull()
  })
})
