import { describe, expect, it } from 'vitest'
import { daysBetween, isCardStatement, reconcile, similarity, statementRange, type OlivoItem } from './reconcile'
import type { StatementTx } from './statement'

// Datos inventados.
const tx = (date: string, description: string, amountCents: number, direction: 'out' | 'in' = 'out', balanceCents?: number): StatementTx => ({
  date,
  description,
  amountCents,
  direction,
  ...(balanceCents !== undefined ? { balanceCents } : {}),
})
const item = (key: string, date: string, concept: string, amountCents: number, direction: 'out' | 'in' = 'out', flexible?: boolean): OlivoItem => ({
  key,
  date,
  concept,
  amountCents,
  direction,
  ...(flexible ? { flexible } : {}),
})
const DEC = { from: '2026-12-01', to: '2026-12-31' }

describe('helpers', () => {
  it('cuenta días', () => {
    expect(daysBetween('2026-12-01', '2026-12-04')).toBe(3)
    expect(daysBetween('2026-12-31', '2027-01-02')).toBe(2)
  })
  it('compara palabras sin tildes', () => {
    expect(similarity('COMPRA SUPERMAXI NORTE', 'Supermaxi')).toBe(1)
    expect(similarity('FARMACIA CRUZ AZUL', 'Farmacias')).toBe(1)
    expect(similarity('PAGO TARJETA', 'Cine')).toBe(0)
  })
  it('periodo y tipo de estado', () => {
    expect(statementRange([tx('2026-12-03', 'a', 1), tx('2026-12-20', 'b', 1)])).toEqual(DEC)
    expect(statementRange([tx('2026-11-16', 'a', 1), tx('2026-12-14', 'b', 1)])).toEqual({ from: '2026-11-16', to: '2026-12-14' })
    expect(statementRange([])).toBeNull()
    expect(isCardStatement([tx('2026-12-03', 'a', 1)])).toBe(true)
    expect(isCardStatement([tx('2026-12-03', 'a', 1, 'out', 500)])).toBe(false)
  })
})

describe('reconcile', () => {
  it('cuadra por monto y fecha cercana', () => {
    const r = reconcile(
      [tx('2026-12-05', 'COMPRA SUPERMAXI', 8540), tx('2026-12-07', 'FARMACIA', 1235)],
      [item('e:1', '2026-12-03', 'Supermaxi', 8540), item('e:2', '2026-12-07', 'Farmacia', 1235)],
      DEC,
    )
    expect(r.matched.map((m) => [m.olivo.key, m.dayGap])).toEqual([
      ['e:1', 2],
      ['e:2', 0],
    ])
    expect(r.bankOnly).toEqual([])
    expect(r.olivoOnly).toEqual([])
  })

  it('no cuadra si la fecha está muy lejos o la dirección es otra', () => {
    const r = reconcile(
      [tx('2026-12-20', 'CINE', 800), tx('2026-12-02', 'DEVOLUCION', 1500, 'in')],
      [item('e:1', '2026-12-02', 'Cine', 800), item('e:2', '2026-12-02', 'Tienda', 1500)],
      DEC,
    )
    expect(r.matched).toEqual([])
    expect(r.bankOnly).toHaveLength(2)
    expect(r.olivoOnly.map((o) => o.key)).toEqual(['e:1', 'e:2'])
  })

  it('con montos iguales repetidos empareja por la fecha más cercana', () => {
    const r = reconcile(
      [tx('2026-12-02', 'BUS', 30), tx('2026-12-09', 'BUS', 30)],
      [item('e:1', '2026-12-09', 'Bus', 30), item('e:2', '2026-12-02', 'Bus', 30), item('e:3', '2026-12-16', 'Bus', 30)],
      DEC,
    )
    expect(r.matched.map((m) => [m.bank.date, m.olivo.key])).toEqual([
      ['2026-12-02', 'e:2'],
      ['2026-12-09', 'e:1'],
    ])
    expect(r.olivoOnly.map((o) => o.key)).toEqual(['e:3'])
  })

  it('a igual monto y fecha, prefiere el que se llama parecido', () => {
    const r = reconcile(
      [tx('2026-12-05', 'NETFLIX', 1099)],
      [item('e:1', '2026-12-05', 'Gimnasio', 1099), item('e:2', '2026-12-05', 'Netflix', 1099)],
      DEC,
    )
    expect(r.matched[0].olivo.key).toBe('e:2')
  })

  it('detecta montos distintos del mismo movimiento', () => {
    const r = reconcile(
      [tx('2026-12-10', 'RESTAURANTE EL PATIO', 2750), tx('2026-12-11', 'TAXI', 450)],
      [item('e:1', '2026-12-10', 'Restaurante El Patio', 2500), item('e:2', '2026-12-13', 'Uber', 400)],
      DEC,
    )
    expect(r.different.map((m) => [m.olivo.key, m.bank.amountCents])).toEqual([['e:1', 2750]])
    // Taxi y Uber: 2 días y sin palabras en común: no se asume que son el mismo.
    expect(r.bankOnly.map((t) => t.description)).toEqual(['TAXI'])
    expect(r.olivoOnly.map((o) => o.key)).toEqual(['e:2'])
  })

  it('el sueldo (fecha aproximada, día 15) cuadra dentro de 25 días y no le quita pareja a otro', () => {
    const r = reconcile(
      [tx('2026-12-01', 'TRANSFERENCIA RECIBIDA EMPRESA', 90000, 'in'), tx('2026-12-20', 'TRANSFERENCIA RECIBIDA', 90000, 'in')],
      [item('s:2026-12', '2026-12-15', 'Sueldo', 90000, 'in', true), item('x:1', '2026-12-20', 'Venta carro', 90000, 'in')],
      DEC,
    )
    expect(r.matched.map((m) => [m.bank.date, m.olivo.key])).toEqual([
      ['2026-12-01', 's:2026-12'],
      ['2026-12-20', 'x:1'],
    ])
  })

  it('lo de Olivo fuera del periodo cuadra pero no se reporta si sobra', () => {
    const r = reconcile(
      [tx('2026-12-01', 'TIENDA', 1000)],
      [item('e:1', '2026-11-29', 'Tienda', 1000), item('e:2', '2026-11-20', 'Otra', 500), item('s:2026-11', '2026-11-15', 'Sueldo', 90000, 'in', true)],
      DEC,
    )
    expect(r.matched.map((m) => m.olivo.key)).toEqual(['e:1'])
    expect(r.olivoOnly).toEqual([])
  })

  it('el sueldo no cuadra con un depósito de otro mes lejano', () => {
    const r = reconcile([tx('2027-01-20', 'SUELDO', 90000, 'in')], [item('s:2026-12', '2026-12-15', 'Sueldo', 90000, 'in', true)], DEC)
    expect(r.matched).toEqual([])
  })

  it('suma totales del banco y de Olivo', () => {
    const r = reconcile(
      [tx('2026-12-01', 'SUELDO', 100000, 'in'), tx('2026-12-02', 'A', 2000), tx('2026-12-03', 'B', 3000)],
      [item('e:1', '2026-12-02', 'A', 2000), item('e:2', '2026-12-28', 'C', 700), item('x:1', '2026-12-01', 'Sueldo', 100000, 'in')],
      DEC,
    )
    expect(r.totals).toEqual({ bankOut: 5000, bankIn: 100000, olivoOut: 2700, olivoIn: 100000 })
  })
})
