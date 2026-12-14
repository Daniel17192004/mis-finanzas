import { describe, expect, it } from 'vitest'
import {
  cleanMerchant,
  emailToLines,
  parseBankAmount,
  parseBankDate,
  parseBankEmail,
  suggestCategory,
  suggestConcept,
  titleCase,
  type BankMovement,
} from './bankEmails'

// Correos de ejemplo con el mismo formato que los reales (datos inventados).
const BOLIVARIANO_COMPRA = `
<html><head><style>td{color:red}</style></head><body>
<table><tr><td><img alt="Avisos24"> Notificaciones bancarias</td></tr>
<tr><td><p>Compra con tarjeta DEBIT CLASICA</p></td></tr>
<tr><td><span>1.00</span> <span>USD</span></td></tr>
<tr><td>AIRBNB * HMRS5TQBCW 4</td></tr>
<tr><td>**** **** **** *061</td></tr>
<tr><td>Titular</td><td>JUAN PEREZ</td></tr>
<tr><td>Lugar</td><td>15-800-5959, UNITED KINGDOM</td></tr>
<tr><td>Fecha</td><td>2026-11-11 22:23:48</td></tr>
</table>
<p>JUAN PEREZ por tu seguridad solo se muestran los 3 &uacute;ltimos n&uacute;meros de tu tarjeta.</p>
<p>Si no realizaste esta transacci&oacute;n, ll&aacute;manos al 24fono 5-50 50 50</p>
</body></html>`

const BOLIVARIANO_AHORRO = `
<div>Avisos24</div><h1>Tu Cuenta Más se ha modificado con éxito.</h1><p>Este es el detalle de tu ahorro.</p>
<table><tr><td>Nº de Cuenta Más</td><td>•••••••085</td></tr></table>
<p>Hola, JUAN PEREZ</p><p>Los cambios realizados en tu ahorro programado se han guardado.</p>
<table><tr><td>Ahorro mensual</td><td>$172.00</td></tr><tr><td>Día de débito</td><td>1 de cada mes</td></tr>
<tr><td>Cuenta débito</td><td>•••••••079</td></tr><tr><td>Fecha</td><td>04-11-2026 10:33:05</td></tr></table>`

const GUAYAQUIL_INTERNA = `
<table>
<tr><td>Banco Guayaquil</td></tr>
<tr><td>Comprobante de Transferencia Interna<br>Banca Móvil Personas<br>Comprobante No.0003030398</td></tr>
<tr><td>Datos del Ordenante</td></tr>
<tr><td>Titular Cuenta:</td><td>PEREZ LOPEZ JUAN CARLOS.</td></tr>
<tr><td>No. de Cuenta:</td><td>004XXX6434</td></tr>
<tr><td>Tipo de Cuenta:</td><td>AHORROS</td></tr>
<tr><td>Datos del Beneficiario</td></tr>
<tr><td>Titular Cuenta:</td><td>Mora Vera Ana Del Ci</td></tr>
<tr><td>No. de Cuenta:</td><td>001XXX5850</td></tr>
<tr><td>Tipo de Cuenta:</td><td>AHORROS</td></tr>
<tr><td>Valor Transferido:</td><td>$ 5.00</td></tr>
<tr><td>Total Debitado</td><td>$ 5.00</td></tr>
<tr><td>Concepto:</td><td>Mar</td></tr>
<tr><td>IP:</td><td></td></tr>
<tr><td>Banca Móvil Personas 01H5 12/12/2026 09:03:04 SEG</td></tr>
</table>`

const GUAYAQUIL_OTRO_BANCO = `
<table>
<tr><td>Banco Guayaquil</td></tr>
<tr><td>Comprobante de Transferencia Interbancaria</td></tr>
<tr><td>Comprobante No.0003565018</td></tr>
<tr><td>Datos del Ordenante</td></tr>
<tr><td>Titular Cuenta:</td><td>PEREZ LOPEZ JUAN CARLOS.</td></tr>
<tr><td>No. de Cuenta:</td><td>004XXX6434</td></tr>
<tr><td>Datos del Beneficiario</td></tr>
<tr><td>Titular Cuenta:</td><td>FLORES RUIZ ANA MARIA</td></tr>
<tr><td>No. de Cuenta:</td><td>104XXX1747</td></tr>
<tr><td>Tipo de Cuenta:</td><td>AHORROS</td></tr>
<tr><td>Banco de la Cuenta:</td><td>BANCO DEL PACIFICO</td></tr>
<tr><td>Valor Transferido:</td><td>$ 4.75</td></tr>
<tr><td>Valor Comisión:</td><td>$ 0.41</td></tr>
<tr><td>Total Debitado:</td><td>$ 5.16</td></tr>
<tr><td>Concepto:</td><td>TRANSFERENCIA A OTRAS INSTITUCIONES FINANCIERAS</td></tr>
<tr><td>Banca Móvil Personas 01H5 10/12/2026 18:45:10 SEG</td></tr>
</table>`

const ROL = `Estimado Colaborador:<br>Para efectos de proporcionar información de sus ingresos mensuales, adjuntamos su rol de pagos:<br>
<b>Período: NOVIEMBRE 2026.</b><br><b>Cédula: 0000000000</b><br><b>Empresa: EMPRESA S.A.</b><br>Atentamente.<br>RECURSOS HUMANOS`

const received = new Date(2026, 11, 13, 10, 0)
const parse = (body: string, from = '', subject = '') => parseBankEmail({ from, subject, body, receivedAt: received })

describe('texto del correo', () => {
  it('convierte HTML en líneas y decodifica acentos', () => {
    const lines = emailToLines('<p>Hola&nbsp;Juan</p><style>x{}</style><td>Transacci&oacute;n</td><td>&#36; 5.00</td>')
    expect(lines).toEqual(['Hola Juan', 'Transacción', '$ 5.00'])
  })

  it('lee montos y fechas en los formatos de los bancos', () => {
    expect(parseBankAmount('1.00')).toBe(100)
    expect(parseBankAmount('$ 5.16')).toBe(516)
    expect(parseBankAmount('1,234.56')).toBe(123456)
    expect(parseBankAmount('1.234,56')).toBe(123456)
    expect(parseBankAmount('1,200')).toBe(120000)
    expect(parseBankAmount('nada')).toBeNull()
    expect(parseBankDate('2026-11-11 22:23:48')).toEqual({ date: '2026-11-11', time: '22:23' })
    expect(parseBankDate('04-11-2026 10:33:05')).toEqual({ date: '2026-11-04', time: '10:33' })
    expect(parseBankDate('Personas 01H5 12/12/2026 09:03:04 SEG')).toEqual({ date: '2026-12-12', time: '09:03' })
    expect(parseBankDate('sin fecha')).toBeNull()
  })

  it('limpia nombres de comercios y personas', () => {
    expect(cleanMerchant('AIRBNB * HMRS5TQBCW 4')).toBe('Airbnb')
    expect(cleanMerchant('UBER *TRIP')).toBe('Uber')
    expect(titleCase('FLORES SANCHEZ MARIA DEL CARMEN')).toBe('Flores Sanchez Maria del Carmen')
  })
})

describe('Banco Bolivariano (Avisos24)', () => {
  it('lee una compra con tarjeta', () => {
    const m = parse(BOLIVARIANO_COMPRA, 'Banco Bolivariano <avisos24@example.com>') as BankMovement
    expect(m).toMatchObject({
      kind: 'movement',
      direction: 'out',
      amountCents: 100,
      date: '2026-11-11',
      detail: {
        type: 'compra',
        counterparty: 'AIRBNB * HMRS5TQBCW 4',
        place: 'United Kingdom',
        time: '22:23',
        bank: 'Banco Bolivariano',
        account: '*061',
      },
    })
    expect(suggestConcept(m)).toBe('Airbnb')
    expect(suggestCategory(m.detail)).toBe('gusto')
  })

  it('reconoce el ahorro programado de la Cuenta Más', () => {
    expect(parse(BOLIVARIANO_AHORRO, 'Banco Bolivariano')).toEqual({
      kind: 'savings',
      amountCents: 17200,
      day: 1,
      bank: 'Banco Bolivariano',
      account: '*085',
      name: 'Cuenta Más',
    })
  })

  it('ignora avisos que no son movimientos', () => {
    expect(parse('<p>Avisos24</p><p>Actualizaste tu número de celular.</p><p>Fecha</p><p>2026-11-01 10:00</p>', 'Banco Bolivariano')).toBeNull()
  })

  it('reconoce transferencias recibidas como ingreso', () => {
    const body = 'Avisos24<br>Transferencia recibida<br>$ 25.50<br>Ordenante<br>MARIA LOPEZ<br>Fecha<br>2026-12-01 08:00:00'
    const m = parse(body, 'Banco Bolivariano') as BankMovement
    expect(m.direction).toBe('in')
    expect(m.amountCents).toBe(2550)
    expect(m.detail.type).toBe('transferencia')
    expect(m.detail.counterparty).toBe('MARIA LOPEZ')
  })
})

describe('Banco Guayaquil (comprobantes de transferencia)', () => {
  it('lee una transferencia interna', () => {
    const m = parse(GUAYAQUIL_INTERNA, 'Banco Guayaquil <notificaciones@example.com>') as BankMovement
    expect(m).toMatchObject({
      direction: 'out',
      amountCents: 500,
      date: '2026-12-12',
      detail: {
        type: 'transferencia',
        counterparty: 'Mora Vera Ana del Ci',
        account: '*6434',
        bank: 'Banco Guayaquil',
        toBank: 'Banco Guayaquil',
        reference: '0003030398',
        note: 'Mar',
        time: '09:03',
      },
    })
    expect(suggestConcept(m)).toBe('Transferencia a Mora Vera Ana')
  })

  it('lee una transferencia a otro banco con comisión', () => {
    const m = parse(GUAYAQUIL_OTRO_BANCO) as BankMovement
    expect(m).toMatchObject({
      amountCents: 516,
      date: '2026-12-10',
      detail: { counterparty: 'Flores Ruiz Ana Maria', toBank: 'Banco del Pacifico', feeCents: 41, reference: '0003565018' },
    })
    expect(m.detail.note).toBeUndefined()
  })
})

describe('rol de pagos', () => {
  it('lo reconoce como sueldo del período', () => {
    expect(parse(ROL, 'RRHH (Roles de Pago) <rrhh@example.com>', 'ROL DE PAGOS NOVIEMBRE 2026')).toEqual({ kind: 'payroll', month: '2026-11' })
  })

  it('ignora correos que no son del banco ni roles', () => {
    expect(parse('<p>Compra ahora con 50% de descuento $10.00</p>', 'Tienda <promo@example.com>')).toBeNull()
  })
})
