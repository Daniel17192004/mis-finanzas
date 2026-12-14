import { describe, expect, it } from 'vitest'
import { allocateByPercent, budgetAlerts, computeBudget, sumByCategory, validateRule } from './budget'
import { DEFAULT_RULE } from './types'

describe('allocateByPercent', () => {
  it('reparte el neto del usuario 70/20/10', () => {
    expect(allocateByPercent(76740, DEFAULT_RULE)).toEqual({ necesidad: 53718, gusto: 15348, deuda_ahorro: 7674 })
  })
  it('la suma siempre es exactamente el total (sin centavos perdidos)', () => {
    for (const total of [1, 99, 100, 10001, 76741, 123457]) {
      const a = allocateByPercent(total, { necesidad: 33, gusto: 33, deuda_ahorro: 34 })
      expect(a.necesidad + a.gusto + a.deuda_ahorro).toBe(total)
    }
  })
  it('el centavo sobrante va a la categoría con mayor residuo', () => {
    expect(allocateByPercent(10001, DEFAULT_RULE)).toEqual({ necesidad: 7001, gusto: 2000, deuda_ahorro: 1000 })
  })
  it('acepta porcentajes en 0', () => {
    expect(allocateByPercent(10000, { necesidad: 80, gusto: 0, deuda_ahorro: 20 })).toEqual({ necesidad: 8000, gusto: 0, deuda_ahorro: 2000 })
  })
})

describe('computeBudget', () => {
  it('calcula meta, real y diferencia', () => {
    const b = computeBudget(76740, DEFAULT_RULE, { necesidad: 14600, gusto: 1000, deuda_ahorro: 0 })
    const nec = b.find((x) => x.category === 'necesidad')!
    expect(nec.targetCents).toBe(53718)
    expect(nec.spentCents).toBe(14600)
    expect(nec.diffCents).toBe(53718 - 14600)
    expect(nec.over).toBe(false)
  })
  it('marca cuando te pasas', () => {
    const b = computeBudget(76740, DEFAULT_RULE, { necesidad: 0, gusto: 16000, deuda_ahorro: 0 })
    const g = b.find((x) => x.category === 'gusto')!
    expect(g.over).toBe(true)
    expect(g.diffCents).toBe(-652)
  })
})

describe('sumByCategory', () => {
  it('suma por categoría', () => {
    expect(
      sumByCategory([
        { category: 'necesidad', amountCents: 2800 },
        { category: 'necesidad', amountCents: 2000 },
        { category: 'gusto', amountCents: 1000 },
      ]),
    ).toEqual({ necesidad: 4800, gusto: 1000, deuda_ahorro: 0 })
  })
})

describe('validateRule', () => {
  it('acepta 70/20/10', () => expect(validateRule(DEFAULT_RULE)).toBeNull())
  it('exige que sume 100', () => {
    expect(validateRule({ necesidad: 70, gusto: 20, deuda_ahorro: 20 })).toBe('Los porcentajes deben sumar 100 % (ahora suman 110 %).')
  })
  it('rechaza negativos y decimales', () => {
    expect(validateRule({ necesidad: 110, gusto: -10, deuda_ahorro: 0 })).toMatch(/no puede ser/)
    expect(validateRule({ necesidad: 69.5, gusto: 20.5, deuda_ahorro: 10 })).toMatch(/entero/)
  })
})

describe('budgetAlerts', () => {
  it('avisa al llegar al 85 % de gustos', () => {
    const spent = { necesidad: 14600, gusto: 13000, deuda_ahorro: 0 }
    const alerts = budgetAlerts(76740, 27600, computeBudget(76740, DEFAULT_RULE, spent))
    expect(alerts).toEqual([{ level: 'warning', message: 'Llevas 85 % de tu presupuesto de gustos. Te quedan $23,48.' }])
  })
  it('alerta en rojo si te pasas', () => {
    const spent = { necesidad: 0, gusto: 16000, deuda_ahorro: 0 }
    const alerts = budgetAlerts(76740, 16000, computeBudget(76740, DEFAULT_RULE, spent))
    expect(alerts[0].level).toBe('danger')
    expect(alerts[0].message).toBe('Te pasaste $6,52 en gustos (104 % del presupuesto).')
  })
  it('felicita cuando cumples la meta de deudas y ahorro', () => {
    const spent = { necesidad: 0, gusto: 0, deuda_ahorro: 8000 }
    const alerts = budgetAlerts(76740, 8000, computeBudget(76740, DEFAULT_RULE, spent))
    expect(alerts).toHaveLength(1)
    expect(alerts[0].level).toBe('success')
  })
  it('avisa si gastas más de lo que ganas', () => {
    const spent = { necesidad: 80000, gusto: 0, deuda_ahorro: 0 }
    const alerts = budgetAlerts(76740, 80000, computeBudget(76740, DEFAULT_RULE, spent))
    expect(alerts[0]).toEqual({ level: 'danger', message: 'Gastaste $32,60 más de lo que ganas este mes.' })
  })
  it('sin gastos no hay alertas', () => {
    expect(budgetAlerts(76740, 0, computeBudget(76740, DEFAULT_RULE, { necesidad: 0, gusto: 0, deuda_ahorro: 0 }))).toEqual([])
  })
})
