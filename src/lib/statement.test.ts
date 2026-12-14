import { describe, expect, it } from 'vitest'
import { parseAmountToken, parseLeadingDate, parseStatement, statementConcept, statementMonth } from './statement'

// Estados de cuenta inventados (nunca datos reales).

describe('parseAmountToken', () => {
  it('lee formatos de Ecuador y de EE.UU.', () => {
    expect(parseAmountToken('1.234,56')?.cents).toBe(123456)
    expect(parseAmountToken('1,234.56')?.cents).toBe(123456)
    expect(parseAmountToken('45,20')?.cents).toBe(4520)
    expect(parseAmountToken('$ 8.50')?.cents).toBe(850)
    expect(parseAmountToken('12.345.678,90')?.cents).toBe(1234567890)
  })
  it('detecta signo y CR', () => {
    expect(parseAmountToken('-12,00')?.negative).toBe(true)
    expect(parseAmountToken('30,00 CR')?.credit).toBe(true)
    expect(parseAmountToken('30,00-')?.negative).toBe(true)
  })
})

describe('parseLeadingDate', () => {
  it('lee fechas con año', () => {
    expect(parseLeadingDate('05/12/2026 COMPRA', '2026-12')?.date).toBe('2026-12-05')
    expect(parseLeadingDate('05-12-26 COMPRA', '2026-12')?.date).toBe('2026-12-05')
    expect(parseLeadingDate('2026-12-05 COMPRA', '2026-12')?.date).toBe('2026-12-05')
    expect(parseLeadingDate('05.12.2026 COMPRA', '2026-12')?.date).toBe('2026-12-05')
  })
  it('lee fechas sin año eligiendo el más cercano al mes', () => {
    expect(parseLeadingDate('05 DIC COMPRA', '2026-12')?.date).toBe('2026-12-05')
    expect(parseLeadingDate('28-DIC COMPRA', '2027-01')?.date).toBe('2026-12-28')
    expect(parseLeadingDate('03/01 COMPRA', '2026-12')?.date).toBe('2027-01-03')
    expect(parseLeadingDate('Dic 05 COMPRA', '2026-12')?.date).toBe('2026-12-05')
  })
  it('no confunde texto con fechas', () => {
    expect(parseLeadingDate('SALDO ANTERIOR 100,00', '2026-12')).toBeNull()
    expect(parseLeadingDate('45/13/2026 X', '2026-12')).toBeNull()
  })
})

describe('parseStatement con columna de saldo (cuenta de ahorros)', () => {
  const lines = [
    'BANCO EJEMPLO S.A.   ESTADO DE CUENTA   Período: Diciembre 2026',
    'Fecha Descripción Débito Crédito Saldo',
    'SALDO ANTERIOR 1.000,00',
    '01/12/2026 TRANSFERENCIA RECIBIDA DE EMPRESA XYZ 1.500,00 2.500,00',
    '03/12/2026 COMPRA SUPERMERCADO LA ESQUINA 85,40 2.414,60',
    '05/12/2026 PAGO TARJETA DE CREDITO 300,00 2.114,60',
    '06/12/2026 RETIRO CAJERO AUTOMATICO 40,00 2.074,60',
    'CENTRO COMERCIAL NORTE',
    '10/12/2026 DEPOSITO EN EFECTIVO 20,00 2.094,60',
    'Página 1 de 2',
    'TOTAL DEBITOS 425,40',
    'SALDO FINAL 2.094,60',
  ]
  const r = parseStatement(lines, '2026-12')

  it('lee todos los movimientos', () => {
    expect(r.txs).toHaveLength(5)
    expect(r.openingCents).toBe(100000)
    expect(r.closingCents).toBe(209460)
  })
  it('usa el saldo para saber si entró o salió (aunque diga PAGO)', () => {
    expect(r.txs.map((t) => [t.amountCents, t.direction])).toEqual([
      [150000, 'in'],
      [8540, 'out'],
      [30000, 'out'],
      [4000, 'out'],
      [2000, 'in'],
    ])
  })
  it('limpia la descripción y une la línea que sigue', () => {
    expect(r.txs[1].description).toBe('COMPRA SUPERMERCADO LA ESQUINA')
    expect(r.txs[3].description).toBe('RETIRO CAJERO AUTOMATICO CENTRO COMERCIAL NORTE')
  })
})

describe('parseStatement con columnas débito y crédito en 0,00', () => {
  it('toma la columna que tiene valor', () => {
    const r = parseStatement(
      ['2026-12-02 NOTA DE DEBITO COMISION 0,50 0,00 99,50', '2026-12-04 INTERES GANADO 0,00 0,12 99,62'],
      '2026-12',
    )
    expect(r.txs.map((t) => [t.amountCents, t.direction])).toEqual([
      [50, 'out'],
      [12, 'in'],
    ])
  })
})

describe('parseStatement de tarjeta de crédito (sin saldo)', () => {
  const lines = [
    'ESTADO DE CUENTA TARJETA VISA',
    '02 DIC FARMACIA SALUD 12,35',
    '04 DIC RESTAURANTE EL PATIO 1,234.50',
    '08 DIC SU PAGO GRACIAS 200,00',
    '09 DIC DEVOLUCION TIENDA 15,00 CR',
    '12 DIC GASOLINERA -5,00',
    '15 DIC CINE 8,00',
  ]
  const r = parseStatement(lines, '2026-12')
  it('sin saldo usa palabras, CR y el signo', () => {
    expect(r.txs.map((t) => [t.description, t.amountCents, t.direction])).toEqual([
      ['FARMACIA SALUD', 1235, 'out'],
      ['RESTAURANTE EL PATIO', 123450, 'out'],
      ['SU PAGO GRACIAS', 20000, 'in'],
      ['DEVOLUCION TIENDA', 1500, 'in'],
      ['GASOLINERA', 500, 'in'],
      ['CINE', 800, 'out'],
    ])
  })
})

describe('parseStatement con fecha valor', () => {
  it('no toma la segunda fecha como monto', () => {
    const r = parseStatement(['05.12.2026 06.12 COMPRA TIENDA 10,00 90,00'], '2026-12')
    expect(r.txs).toEqual([
      { date: '2026-12-05', description: 'COMPRA TIENDA', amountCents: 1000, direction: 'out', balanceCents: 9000 },
    ])
  })
})

describe('statementMonth', () => {
  it('elige el mes con más movimientos', () => {
    const r = parseStatement(['28/11/2026 A 1,00', '02/12/2026 B 2,00', '03/12/2026 C 3,00'], '2026-12')
    expect(statementMonth(r.txs, '2026-01')).toBe('2026-12')
    expect(statementMonth([], '2026-01')).toBe('2026-01')
  })
})

describe('statementConcept', () => {
  it('quita palabras del banco y números al final', () => {
    expect(statementConcept('COMPRA SUPERMAXI NORTE 0045')).toBe('Supermaxi Norte')
    expect(statementConcept('CONSUMO POS FARMACIA CRUZ AZUL REF 99812')).toBe('Farmacia Cruz Azul')
    expect(statementConcept('TRANSFERENCIA RECIBIDA DE EMPRESA XYZ')).toBe('Empresa Xyz')
    expect(statementConcept('UBER *TRIP 554')).toBe('Uber')
    expect(statementConcept('PAGO')).toBe('Pago')
    expect(statementConcept('RETIRO CAJERO AUTOMATICO')).toBe('Retiro Cajero Automatico')
  })
})
