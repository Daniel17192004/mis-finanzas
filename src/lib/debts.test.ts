import { describe, expect, it } from 'vitest'
import {
  amortize,
  applyPayment,
  compareStrategies,
  debtsWithProblems,
  monthlyInterestCents,
  neverReasonText,
  orderDebts,
  recommendTarget,
  simulateMinimumOnly,
  simulateStrategy,
  type DebtInput,
} from './debts'

describe('amortize', () => {
  it('calcula a mano 3 meses: $1.000 al 12 % pagando $500', () => {
    // Mes 1: 1000 + 10 = 1010 − 500 = 510
    // Mes 2: 510 + 5,10 = 515,10 − 500 = 15,10
    // Mes 3: 15,10 + 0,15 = 15,25 → se paga todo
    expect(amortize(100000, 12, 50000)).toEqual({ status: 'ok', months: 3, totalInterestCents: 1525, totalPaidCents: 101525 })
  })

  it('coincide con la fórmula de anualidades: $1.000 al 12 % pagando $100', () => {
    const r = amortize(100000, 12, 10000)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.months).toBe(11)
    // Fórmula cerrada: interés ≈ $58,99 (tolerancia de redondeo mensual: 5 centavos)
    expect(Math.abs(r.totalInterestCents - 5899)).toBeLessThanOrEqual(5)
  })

  it('coincide con la fórmula: $5.000 al 16 % pagando $200 tarda 31 meses', () => {
    const r = amortize(500000, 16, 20000)
    expect(r.status === 'ok' && r.months).toBe(31)
  })

  it('tasa 0 %: sin interés y meses exactos', () => {
    expect(amortize(100000, 0, 10000)).toEqual({ status: 'ok', months: 10, totalInterestCents: 0, totalPaidCents: 100000 })
    expect(amortize(100000, 0, 30000)).toEqual({ status: 'ok', months: 4, totalInterestCents: 0, totalPaidCents: 100000 })
  })

  it('cuota igual al interés: nunca termina', () => {
    // $1.000 al 24 % → interés mensual $20
    expect(monthlyInterestCents(100000, 24)).toBe(2000)
    expect(amortize(100000, 24, 2000)).toEqual({ status: 'never', reason: 'payment_below_interest', firstMonthInterestCents: 2000 })
  })

  it('cuota menor al interés: nunca termina y lo explica', () => {
    const r = amortize(100000, 24, 1500)
    expect(r.status).toBe('never')
    if (r.status !== 'never') return
    expect(neverReasonText(r)).toBe('La cuota no cubre ni el interés del mes ($20,00). Con esta cuota la deuda nunca se termina.')
  })

  it('sin cuota o saldo en cero', () => {
    expect(amortize(100000, 0, 0)).toMatchObject({ status: 'never', reason: 'no_payment' })
    expect(amortize(0, 20, 1000)).toEqual({ status: 'ok', months: 0, totalInterestCents: 0, totalPaidCents: 0 })
  })

  it('cuota apenas mayor al interés: más de 100 años', () => {
    // $120.000 al 1 % → interés $100/mes. Pagando $150, la fórmula da ~1.318 meses (> 1.200).
    expect(amortize(12000000, 1, 15000)).toMatchObject({ status: 'never', reason: 'too_long' })
    // Con 1 centavo sobre el interés al 24 % sí termina (≈ 616 meses por fórmula).
    expect(amortize(10000000, 24, 200001)).toMatchObject({ status: 'ok' })
  })
})

const tarjeta: DebtInput = { id: 1, creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 2500, annualRatePct: 24 }
const almacen: DebtInput = { id: 2, creditor: 'Almacén', balanceCents: 20000, minPaymentCents: 2000, annualRatePct: 0 }
const prestamo: DebtInput = { id: 3, creditor: 'Préstamo', balanceCents: 300000, minPaymentCents: 10000, annualRatePct: 15 }
const debts = [tarjeta, almacen, prestamo]

describe('orden de estrategias', () => {
  it('avalancha: tasa más alta primero', () => {
    expect(orderDebts(debts, 'avalanche').map((d) => d.id)).toEqual([1, 3, 2])
  })
  it('bola de nieve: saldo más chico primero', () => {
    expect(orderDebts(debts, 'snowball').map((d) => d.id)).toEqual([2, 1, 3])
  })
  it('ignora deudas pagadas', () => {
    expect(orderDebts([...debts, { ...tarjeta, id: 9, balanceCents: 0 }], 'snowball')).toHaveLength(3)
  })
})

describe('simulateStrategy', () => {
  it('caso a mano con tasa 0 %: el pago liberado se reinvierte (bola de nieve)', () => {
    const x: DebtInput = { id: 'x', creditor: 'X', balanceCents: 30000, minPaymentCents: 5000, annualRatePct: 0 }
    const y: DebtInput = { id: 'y', creditor: 'Y', balanceCents: 10000, minPaymentCents: 5000, annualRatePct: 0 }
    // Presupuesto $100/mes. Mes 2 se termina Y; desde el mes 3 van $100 a X → termina en el mes 4.
    const r = simulateStrategy([x, y], 0, 'snowball')
    expect(r.feasible).toBe(true)
    expect(r.months).toBe(4)
    expect(r.payoffs).toEqual([
      { id: 'y', creditor: 'Y', month: 2 },
      { id: 'x', creditor: 'X', month: 4 },
    ])
    expect(r.totalInterestCents).toBe(0)
    // Pagando solo mínimos, X tardaría 6 meses
    expect(simulateMinimumOnly([x, y]).months).toBe(6)
  })

  it('una sola deuda da lo mismo que amortize con mínimo + extra', () => {
    const r = simulateStrategy([{ ...tarjeta }], 2500, 'avalanche')
    const a = amortize(50000, 24, 5000)
    expect(a.status).toBe('ok')
    if (a.status !== 'ok') return
    expect(r.months).toBe(a.months)
    expect(r.totalInterestCents).toBe(a.totalInterestCents)
  })

  it('conserva el dinero: total pagado = saldos + intereses', () => {
    for (const s of ['avalanche', 'snowball'] as const) {
      const r = simulateStrategy(debts, 5000, s)
      expect(r.feasible).toBe(true)
      expect(r.totalPaidCents).toBe(370000 + r.totalInterestCents)
      expect(r.payoffs).toHaveLength(3)
    }
  })

  it('la avalancha nunca paga más interés que la bola de nieve', () => {
    for (const extra of [0, 1000, 5000, 20000]) {
      const c = compareStrategies(debts, extra)
      expect(c.avalanche.totalInterestCents).toBeLessThanOrEqual(c.snowball.totalInterestCents)
    }
  })

  it('pagar extra ahorra interés y meses frente a pagar solo mínimos', () => {
    const c = compareStrategies(debts, 5000)
    expect(c.baseline.feasible).toBe(true)
    expect(c.avalanche.months).toBeLessThan(c.baseline.months)
    expect(c.avalancheSavingsCents!).toBeGreaterThan(0)
    expect(c.snowballSavingsCents!).toBeGreaterThan(0)
    expect(c.avalancheSavingsCents!).toBeGreaterThanOrEqual(c.snowballSavingsCents!)
  })

  it('bola de nieve termina primero la deuda más chica', () => {
    expect(simulateStrategy(debts, 5000, 'snowball').payoffs[0].id).toBe(2)
  })

  it('detecta cuando el presupuesto no cubre los intereses', () => {
    const big: DebtInput = { id: 1, creditor: 'Banco', balanceCents: 100000, minPaymentCents: 1000, annualRatePct: 24 }
    expect(simulateStrategy([big], 0, 'avalanche').feasible).toBe(false)
    expect(simulateStrategy([big], 2000, 'avalanche').feasible).toBe(true)
  })

  it('el extra rescata una deuda cuya cuota mínima no cubre el interés', () => {
    const big: DebtInput = { id: 1, creditor: 'Banco', balanceCents: 100000, minPaymentCents: 1000, annualRatePct: 24 }
    expect(debtsWithProblems([big, almacen]).map((d) => d.id)).toEqual([1])
    expect(simulateMinimumOnly([big, almacen]).feasible).toBe(false)
    expect(simulateStrategy([big, almacen], 0, 'snowball').feasible).toBe(true)
  })

  it('sin deudas no hay nada que simular', () => {
    expect(simulateStrategy([], 5000, 'avalanche')).toMatchObject({ feasible: true, months: 0 })
  })
})

describe('compareStrategies y recomendación', () => {
  it('compara los 3 escenarios con $50 extra', () => {
    const c = compareStrategies(debts, 5000)
    // Solo mínimos: el préstamo ($3.000 al 15 % pagando $100) tarda 38 meses (fórmula: 37,8)
    expect(c.baseline.months).toBe(38)
    expect(c.baseline.totalInterestCents).toBe(92852)
    expect(c.avalanche).toMatchObject({ months: 22, totalInterestCents: 55274 })
    expect(c.snowball).toMatchObject({ months: 22, totalInterestCents: 57005 })
    expect(c.avalancheSavingsCents).toBe(92852 - 55274)
    expect(c.recommended).toBe('avalanche')
    expect(c.reason).toBe('La avalancha te ahorra $17,31 en intereses frente a la bola de nieve. Es la opción más barata.')
  })

  it('recomienda avalancha con diferencias grandes de tasa', () => {
    const cara: DebtInput = { id: 'a', creditor: 'Tarjeta cara', balanceCents: 400000, minPaymentCents: 12000, annualRatePct: 30 }
    const barata: DebtInput = { id: 'b', creditor: 'Familiar', balanceCents: 30000, minPaymentCents: 3000, annualRatePct: 0 }
    const c = compareStrategies([cara, barata], 10000)
    expect(c.snowball.totalInterestCents - c.avalanche.totalInterestCents).toBeGreaterThanOrEqual(1000)
    expect(c.recommended).toBe('avalanche')
  })

  it('si cuestan lo mismo, recomienda bola de nieve por motivación', () => {
    // La más chica también es la de tasa más alta → ambos órdenes coinciden
    const a: DebtInput = { id: 'a', creditor: 'A', balanceCents: 20000, minPaymentCents: 2000, annualRatePct: 20 }
    const b: DebtInput = { id: 'b', creditor: 'B', balanceCents: 90000, minPaymentCents: 4000, annualRatePct: 10 }
    const c = compareStrategies([a, b], 3000)
    expect(c.avalanche.totalInterestCents).toBe(c.snowball.totalInterestCents)
    expect(c.recommended).toBe('snowball')
    expect(c.reason).toMatch(/cuestan lo mismo/)
  })

  it('una sola deuda', () => {
    expect(compareStrategies([tarjeta], 1000).reason).toBe('Solo tienes una deuda: pon todo el extra en Tarjeta.')
  })

  it('sin deudas', () => {
    expect(compareStrategies([], 1000).reason).toMatch(/No tienes deudas/)
  })

  it('explica qué deuda atacar primero', () => {
    expect(recommendTarget(debts, 'avalanche')!.debt.id).toBe(1)
    expect(recommendTarget(debts, 'avalanche')!.reason).toMatch(/tasa más alta \(24 % anual\)/)
    expect(recommendTarget(debts, 'snowball')!.debt.id).toBe(2)
    expect(recommendTarget(debts, 'snowball')!.reason).toMatch(/más pequeña \(\$200,00\)/)
    expect(recommendTarget([], 'snowball')).toBeNull()
  })
})

describe('applyPayment', () => {
  it('descuenta el pago del saldo', () => {
    expect(applyPayment(50000, 12000)).toEqual({ newBalanceCents: 38000, overpaidCents: 0 })
  })
  it('nunca deja saldo negativo', () => {
    expect(applyPayment(5000, 8000)).toEqual({ newBalanceCents: 0, overpaidCents: 3000 })
  })
})
