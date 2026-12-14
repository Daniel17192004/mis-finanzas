import { describe, expect, it } from 'vitest'
import { diagnose } from './advisor'
import { summarizeMonth } from './summary'
import { DEFAULT_RULE } from './types'
import { answer, canAfford, type ChatContext } from './advisorChat'

function ctx(opts: { spentWant?: number; saved?: number; debts?: boolean } = {}): ChatContext {
  const summary = summarizeMonth({ grossCents: 100000, deductions: [] }, [], [
    { category: 'necesidad', amountCents: 30000 },
    { category: 'gusto', amountCents: opts.spentWant ?? 5000 },
  ], DEFAULT_RULE)
  const diagnosis = diagnose({
    netCents: 100000,
    fixedNeedsCents: 30000,
    fixedWantsCents: 0,
    debts: opts.debts ? [{ id: 1, creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 5000, annualRatePct: 16 }] : [],
    emergencySavedCents: opts.saved ?? 60000,
    dependents: 0,
    incomeType: 'fijo',
    goal: 'ahorro',
  })
  return { summary, diagnosis, freedomText: opts.debts ? 'junio de 2027' : null, debtCount: opts.debts ? 1 : 0 }
}

describe('¿me alcanza?', () => {
  it('sí, si está dentro del presupuesto de gustos', () => {
    // gustos: 20 % de $1.000 = $200; gastado $50 → quedan $150
    const a = canAfford(10000, ctx())
    expect(a.verdict).toBe('si')
    expect(a.text).toContain('te quedan $150,00')
    expect(a.text).toContain('$50,00')
  })
  it('con cuidado si se pasa de los gustos', () => {
    const a = canAfford(20000, ctx())
    expect(a.verdict).toBe('cuidado')
    expect(a.text).toContain('por $50,00')
  })
  it('con cuidado si no hay colchón de emergencia', () => {
    expect(canAfford(5000, ctx({ saved: 0 })).verdict).toBe('cuidado')
  })
  it('no, si supera lo disponible del mes', () => {
    const a = canAfford(80000, ctx())
    expect(a.verdict).toBe('no')
    expect(a.text).toContain('te faltarían $150,00')
  })
})

describe('preguntas frecuentes', () => {
  it('cómo voy', () => {
    expect(answer('como_voy', ctx()).verdict).toBe('si')
    expect(answer('como_voy', ctx({ spentWant: 30000 })).verdict).toBe('cuidado')
  })
  it('deuda o ahorro', () => {
    expect(answer('deuda_o_ahorro', ctx()).text).toMatch(/^No tienes deudas/)
    expect(answer('deuda_o_ahorro', ctx({ debts: true })).text).toMatch(/^Deudas/)
    expect(answer('deuda_o_ahorro', ctx({ debts: true, saved: 0 })).text).toMatch(/^Las dos cosas/)
  })
  it('cuándo salgo de deudas', () => {
    expect(answer('cuando_libre', ctx({ debts: true })).text).toContain('junio de 2027')
    expect(answer('cuando_libre', ctx()).verdict).toBe('si')
  })
  it('dónde gasto más', () => {
    expect(answer('donde_gasto', ctx()).text).toMatch(/^Donde más gastas es en necesidades/)
  })
  it('todas las preguntas responden algo', () => {
    for (const t of ['como_voy', 'deuda_o_ahorro', 'cuanto_ahorrar', 'cuando_libre', 'donde_gasto', 'recortar'] as const) {
      expect(answer(t, ctx({ debts: true })).text.length).toBeGreaterThan(20)
    }
  })
})
