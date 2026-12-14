import { describe, expect, it } from 'vitest'
import {
  cleanMerchant,
  emailToLines,
  isOwnName,
  markOwnTransfers,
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

// Formatos reales vistos en los correos (datos cambiados).
const R = new Date(2026, 11, 3, 10, 30)
const p2 = (from: string, subject: string, body: string, at = R) => parseBankEmail({ from, subject, body, receivedAt: at })
const BB = 'Banco Bolivariano <Avisos24@bolivariano.com>'

describe('formatos reales del Bolivariano', () => {
  it('compra con el formato nuevo (comercio en "Gracias por usar…")', () => {
    const body = `<div>Gracias por usar tu tarjeta DEBIT CLASICA en SWEET &amp; COFFEE PRIMAX G.</div>
<table><tr><td>Compra con tarjeta DEBIT CLASICA</td></tr><tr><td>$3.60</td></tr><tr><td>SWEET &amp; COFFEE PRIMAX G</td></tr>
<tr><td>•••• •••• •••• •061</td></tr><tr><td>Titular</td><td>JUAN PEREZ</td></tr><tr><td>Lugar</td><td>UAYAQUIL, ECUADOR</td></tr>
<tr><td>Fecha</td><td>2026-12-06 01:21:29</td></tr></table>`
    const m = p2(BB, '🎄🎅 Compra con tarjeta por 3.60 USD  💳', body) as BankMovement
    expect(m).toMatchObject({ amountCents: 360, date: '2026-12-06', holder: 'JUAN PEREZ', detail: { type: 'compra', counterparty: 'SWEET & COFFEE PRIMAX G', place: 'Guayaquil, Ecuador', account: '*061', time: '01:21' } })
  })

  it('compra con el formato viejo (monto y comercio en la misma línea)', () => {
    const body = `<p>Gracias por usar tu tarjeta DEBIT CLASICA en DPIKEOS G. Banco Bolivariano.</p><h2>Compra con tarjeta DEBIT CLASICA</h2>
<h3>1.50 USD DPIKEOS G **** **** **** *061</h3><table><tr><td>Fecha</td><td>2026-11-17 13:30:21</td></tr></table>`
    const m = p2(BB, 'Compra con tarjeta DEBIT CLASICA por 1.50USD en DPIKEOS               G 💳', body) as BankMovement
    expect(m).toMatchObject({ amountCents: 150, date: '2026-11-17', detail: { counterparty: 'DPIKEOS G', account: '*061' } })
  })

  it('transferencia a otra persona (fecha en mes/día)', () => {
    const body = `<p>30.00 USD enviado a MARIA LOPEZ VERA. Gracias por usar 24móvil .</p><table><tr><td>¡Transferencia exitosa!</td></tr>
<tr><td>$30.00</td></tr><tr><td>Enviado a MARIA LOPEZ VERA, Cta.AHO •••••••525</td></tr>
<tr><td>Cuenta del débito</td><td>•••••••079</td></tr><tr><td>Fecha</td><td>12/03/2026 10:22:45</td></tr></table>`
    const m = p2(BB, 'Has realizado una transferencia 💵', body) as BankMovement
    expect(m).toMatchObject({ direction: 'out', amountCents: 3000, date: '2026-12-03', own: false, detail: { type: 'transferencia', counterparty: 'Maria Lopez Vera', account: '*079', time: '10:22' } })
    expect(suggestConcept(m)).toBe('Transferencia a Maria Lopez Vera')
  })

  it('transferencia a tu propia cuenta sale como "entre tus cuentas"', () => {
    const body = `<table><tr><td>¡Transferencia exitosa!</td></tr><tr><td>$22.00</td></tr><tr><td>Transferidos a tu Cta. AHO •••••••079</td></tr>
<tr><td>Cuenta del débito</td><td>•••••••085</td></tr><tr><td>Fecha</td><td>12/04/2026 22:21:35</td></tr></table>`
    const m = p2(BB, 'Has realizado una transferencia a tu cuenta  💵', body, new Date(2026, 11, 4, 22, 30)) as BankMovement
    expect(m).toMatchObject({ amountCents: 2200, date: '2026-12-04', own: true })
  })

  it('retiro en cajero', () => {
    const body = `<table><tr><td>Retiro con tu tarjeta DEBIT CLASICA</td></tr><tr><td>$50.00</td></tr><tr><td>CHIMBORAZO 3310 Y AZUA</td></tr>
<tr><td>•••• •••• •••• •061</td></tr><tr><td>Lugar</td><td>ECUADOR, GUAYAQUIL</td></tr><tr><td>Fecha</td><td>2026-12-01 17:56:19</td></tr></table>`
    const m = p2(BB, 'Retiro con tarjeta DEBIT CLASICA por 50.00 USD 💳', body) as BankMovement
    expect(m).toMatchObject({ amountCents: 5000, detail: { type: 'retiro', counterparty: 'Cajero automático', place: 'Chimborazo 3310 y Azua, Ecuador, Guayaquil' } })
    expect(suggestConcept(m)).toBe('Retiro de efectivo')
  })

  it('débito del ahorro programado (fecha en día/mes)', () => {
    const body = `<table><tr><td>Débito ahorro programado exitoso</td></tr><tr><td>JUAN PEREZ Se ha debitado exitosamente de tu Cuenta XXXXXXX079 y se ha acreditado tu aporte mensual a tu Cuenta CUENTA MAS No. XXXXXXX085</td></tr>
<tr><td>$172.00</td></tr><tr><td>Fecha</td><td>01/12/2026 16:56:29</td></tr></table>`
    const m = p2(BB, 'Ahorro programado de tu CUENTA MAS', body, new Date(2026, 11, 1, 23, 0)) as BankMovement
    expect(m).toMatchObject({ amountCents: 17200, date: '2026-12-01', own: true, detail: { type: 'ahorro', counterparty: 'Cuenta Mas' } })
    expect(suggestCategory(m.detail)).toBe('deuda_ahorro')
  })

  it('ignora publicidad y avisos de acceso', () => {
    expect(p2(BB, '🎄Cada $50 de consumo te llevan a ganar $30,000 💰', '<p>Regístrate y participa por $30000.</p><p>Consumo mínimo $50.00</p>')).toBeNull()
    expect(p2(BB, 'Ingreso exitoso 24móvil ✅', '<p>¡Ingreso exitoso!</p><p>Fecha 17/11/2026 21:41:50</p>')).toBeNull()
  })
})

describe('formatos reales del Banco Guayaquil', () => {
  it('consumo con tarjeta de débito', () => {
    const body = `<div class="preheader">Consumo nacional con tu tarjeta MASTERCARD DEBIT </div><h1>Detalle de tu consumo</h1><h2>$2.90</h2>
<p>BOMBON CENTRO SUR      </p><div><p>MASTERCARD DEBIT &#8211; 514440-XXXXXX-9000</p><hr>Consumo nacional 2026/12/10 A LAS 12:44:14</p></div>`
    const m = p2('Banco Guayaquil <BancoGuayaquil@bancoguayaquil.com>', 'Consumo por $ 2.90 en BOMBON CENTRO SUR', body, new Date(2026, 11, 11)) as BankMovement
    expect(m).toMatchObject({ amountCents: 290, date: '2026-12-10', detail: { type: 'compra', counterparty: 'BOMBON CENTRO SUR', account: '*9000', time: '12:44', bank: 'Banco Guayaquil' } })
  })

  it('reconoce transferencias a tu mismo nombre', () => {
    expect(isOwnName('Gonzalez Andrade Juan Carlos', ['JUAN GONZALEZ'])).toBe(true)
    expect(isOwnName('Andrade Alvarado Maria', ['PEREZ ANDRADE JUAN CARLOS'])).toBe(false)
    const a = p2('Banco Guayaquil', '', GUAYAQUIL_INTERNA.replace('Mora Vera Ana Del Ci', 'JUAN CARLOS PEREZ'), new Date(2026, 11, 12)) as BankMovement
    const b = p2('Banco Guayaquil', '', GUAYAQUIL_OTRO_BANCO, new Date(2026, 11, 10)) as BankMovement
    markOwnTransfers([a, b])
    expect(a.own).toBe(true)
    expect(b.own).toBeFalsy()
  })
})
