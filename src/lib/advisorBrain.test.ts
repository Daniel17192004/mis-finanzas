import { describe, expect, it } from 'vitest'
import { diagnose } from './advisor'
import { summarizeMonth } from './summary'
import { DEFAULT_RULE } from './types'
import { detectIntents, extractAmount, reply, type BrainContext, type BrainExpense } from './advisorBrain'

// Datos inventados.
const exp = (concept: string, amountCents: number, category: BrainExpense['category'], date: string): BrainExpense => ({ concept, amountCents, category, date })

function ctx(over: Partial<BrainContext> = {}): BrainContext {
  const expenses = [
    exp('Arriendo', 30000, 'necesidad', '2026-12-01'),
    exp('Supermaxi', 8000, 'necesidad', '2026-12-03'),
    exp('Uber', 450, 'gusto', '2026-12-04'),
    exp('KFC', 1200, 'gusto', '2026-12-05'),
    exp('Uber', 600, 'gusto', '2026-12-09'),
  ]
  const summary = summarizeMonth({ grossCents: 100000, deductions: [] }, [], expenses, DEFAULT_RULE)
  const diagnosis = diagnose({
    netCents: 100000,
    fixedNeedsCents: 30000,
    fixedWantsCents: 0,
    debts: [{ id: 1, creditor: 'Tarjeta Visa', balanceCents: 50000, minPaymentCents: 5000, annualRatePct: 16.5 }],
    emergencySavedCents: 20000,
    dependents: 0,
    incomeType: 'fijo',
    goal: 'ahorro',
  })
  return {
    summary,
    diagnosis,
    freedomText: 'junio de 2027',
    debtCount: 1,
    name: 'Ana',
    today: '2026-12-10',
    month: '2026-12',
    expenses,
    prevExpenses: [exp('Arriendo', 30000, 'necesidad', '2026-11-01'), exp('Uber', 2000, 'gusto', '2026-11-05')],
    goals: [{ name: 'Viaje', targetCents: 120000, savedCents: 30000, deadline: '2027-05' }],
    debts: [{ creditor: 'Tarjeta Visa', balanceCents: 50000, annualRatePct: 16.5, minPaymentCents: 5000 }],
    installments: [{ concept: 'Televisor', thisMonthCents: 5000, remainingCents: 20000, remainingCount: 4 }],
    emergencySavedCents: 20000,
    invest: { verdict: 'primero', headline: 'Todavía no: primero ordena tu base', summary: 'Paga tu deuda cara.', monthlyCents: 0 },
    grossCents: 100000,
    deductionsCents: 0,
    daysLeft: 22,
    ...over,
  }
}

describe('extractAmount', () => {
  it('lee montos escritos de muchas formas', () => {
    expect(extractAmount('me alcanza para $1.200?')).toBe(120000)
    expect(extractAmount('un celular de 450,50')).toBe(45050)
    expect(extractAmount('algo de 2 mil')).toBe(200000)
    expect(extractAmount('300 dolares')).toBe(30000)
    expect(extractAmount('la regla 70-20-10')).toBeNull()
    expect(extractAmount('en 2027 quiero viajar')).toBeNull()
    expect(extractAmount('sin números')).toBeNull()
  })
})

describe('detectIntents', () => {
  it('entiende sin tildes ni signos', () => {
    expect(detectIntents('como voy este mes')).toEqual(['como_voy'])
    expect(detectIntents('CÓMO VOY')).toEqual(['como_voy'])
  })
  it('varias preguntas en un solo mensaje, en orden', () => {
    expect(detectIntents('como voy y cuanto debo ahorrar al mes')).toEqual(['como_voy', 'cuanto_ahorrar'])
  })
  it('lo específico tapa lo general', () => {
    expect(detectIntents('pago deudas o ahorro?')).toEqual(['deuda_o_ahorro'])
    expect(detectIntents('cuando salgo de deudas')).toEqual(['cuando_libre'])
  })
  it('un número solo es ¿me alcanza?', () => {
    expect(detectIntents('500')).toEqual(['afford'])
    expect(detectIntents('$1.200')).toEqual(['afford'])
  })
})

describe('reply', () => {
  it('cuánto gasté en algo (con sinónimos)', () => {
    const [a] = reply('¿Cuánto gasté en Uber?', ctx())
    expect(a.text).toContain('$10,50')
    expect(a.text).toContain('2 gastos')
    const [b] = reply('cuanto llevo en comida', ctx())
    expect(b.text).toContain('$12,00')
    const [c] = reply('cuánto gasté en gustos', ctx())
    expect(c.text).toContain('$22,50')
  })
  it('cuánto gasté el mes pasado', () => {
    const [a] = reply('cuanto gaste en uber el mes pasado', ctx())
    expect(a.text).toContain('$20,00')
    expect(a.text).toContain('el mes pasado')
  })
  it('no encuentra y lo dice', () => {
    expect(reply('cuánto gasté en gimnasio', ctx())[0].text).toMatch(/No encuentro gastos de “Gimnasio”/)
  })
  it('¿me alcanza? con el monto de la pregunta', () => {
    const [a] = reply('me alcanza para un celular de $400?', ctx())
    expect(a.text).toMatch(/^Para algo de \$400,00/)
    expect(a.verdict).toBeDefined()
    expect(reply('me alcanza para un celular?', ctx())[0].text).toMatch(/¿Cuánto cuesta\?/)
  })
  it('varias preguntas → varias respuestas', () => {
    const r = reply('¿Cómo voy? ¿Cuánto gasté en uber? ¿Y cómo van mis metas?', ctx())
    expect(r).toHaveLength(3)
    expect(r[1].text).toContain('$10,50')
    expect(r[2].text).toContain('“Viaje” va en 25 %')
  })
  it('gasto y compra en la misma oración usan cada uno su parte', () => {
    const r = reply('cuanto gaste en uber y me alcanza para algo de 300', ctx())
    expect(r.map((a) => a.text.slice(0, 20))).toHaveLength(2)
    expect(r[0].text).toContain('$10,50')
    expect(r[1].text).toMatch(/^Para algo de \$300,00/)
  })
  it('deudas, fondo, diferidos, invertir y comparación', () => {
    expect(reply('cuanto debo', ctx())[0].text).toContain('Tarjeta Visa')
    expect(reply('mi fondo de emergencia', ctx())[0].text).toContain('Llevas $200,00')
    expect(reply('mis cuotas de diferidos', ctx())[0].text).toContain('$50,00 en cuotas')
    expect(reply('me conviene invertir en una poliza?', ctx())[0].verdict).toBe('no')
    expect(reply('voy mejor que el mes pasado?', ctx())[0].text).toContain('A esta misma fecha')
  })
  it('cuánto me queda al día', () => {
    expect(reply('cuanto puedo gastar al dia', ctx())[0].text).toMatch(/gasta hasta \$\d/)
  })
  it('temas generales: cripto, estafa, décimos, la app', () => {
    expect(reply('invierto en bitcoin?', ctx())[0].text).toContain('5 %')
    expect(reply('me ofrecen duplicar mi plata, es estafa?', ctx())[0].verdict).toBe('no')
    expect(reply('que hago con el decimo tercero', ctx())[0].text).toContain('20 de diciembre')
    expect(reply('como importo de gmail', ctx())[0].text).toContain('Importar de Gmail')
  })
  it('saludo y no entendido', () => {
    expect(reply('hola', ctx())[0].text).toMatch(/^¡Hola, Ana!/)
    expect(reply('asdf qwer', ctx())[0].text).toMatch(/No estoy seguro/)
    expect(reply('   ', ctx())).toEqual([])
  })
  it('las respuestas traen botón para abrir la pantalla', () => {
    expect(reply('como van mis metas', ctx())[0].go).toEqual({ label: 'Ver mis metas', tab: 'plan', sub: 'metas' })
  })
  it('máximo 5 respuestas', () => {
    expect(reply('como voy, cuanto debo, mis metas, mi fondo de emergencia, invertir, diferidos, mi sueldo', ctx()).length).toBeLessThanOrEqual(5)
  })
})
