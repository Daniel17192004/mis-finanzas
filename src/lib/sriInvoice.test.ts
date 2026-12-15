import { describe, expect, it } from 'vitest'
import { computeRebate, parseInvoiceXml, parseSriReport, sriDate, suggestRubro, toCents, totalsByRubro } from './sriInvoice'

// Facturas inventadas (RUC, claves y nombres de prueba).
const CLAVE = '0512202601179000000000120010020000123451234567810'
const factura = (opts: { buyer?: string; buyerName?: string; ambiente?: string; supplier?: string } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<factura id="comprobante" version="1.1.0">
  <infoTributaria>
    <ambiente>${opts.ambiente ?? '2'}</ambiente><tipoEmision>1</tipoEmision>
    <razonSocial>${opts.supplier ?? 'FARMACIAS DE PRUEBA S.A.'}</razonSocial>
    <nombreComercial>Farmacia Prueba</nombreComercial>
    <ruc>1790000000001</ruc><claveAcceso>${CLAVE}</claveAcceso><codDoc>01</codDoc>
    <estab>001</estab><ptoEmi>002</ptoEmi><secuencial>12345</secuencial>
  </infoTributaria>
  <infoFactura>
    <fechaEmision>05/12/2026</fechaEmision>
    <tipoIdentificacionComprador>05</tipoIdentificacionComprador>
    <razonSocialComprador>${opts.buyerName ?? 'CLIENTE DE PRUEBA'}</razonSocialComprador>
    <identificacionComprador>${opts.buyer ?? '0900000000'}</identificacionComprador>
    <totalSinImpuestos>20.00</totalSinImpuestos><totalDescuento>0.00</totalDescuento>
    <totalConImpuestos>
      <totalImpuesto><codigo>2</codigo><codigoPorcentaje>0</codigoPorcentaje><baseImponible>12.00</baseImponible><valor>0.00</valor></totalImpuesto>
      <totalImpuesto><codigo>2</codigo><codigoPorcentaje>4</codigoPorcentaje><baseImponible>8.00</baseImponible><valor>1.20</valor></totalImpuesto>
    </totalConImpuestos>
    <propina>0.00</propina><importeTotal>21.20</importeTotal><moneda>DOLAR</moneda>
  </infoFactura>
  <detalles>
    <detalle><descripcion>PARACETAMOL 500MG &amp; VITAMINA C</descripcion><precioTotalSinImpuesto>12.00</precioTotalSinImpuesto></detalle>
    <detalle><descripcion>ALCOHOL ANTISEPTICO</descripcion><precioTotalSinImpuesto>8.00</precioTotalSinImpuesto></detalle>
  </detalles>
</factura>`

describe('toCents y sriDate', () => {
  it('lee montos y fechas', () => {
    expect(toCents('21.20')).toBe(2120)
    expect(toCents('1,234.50')).toBe(123450)
    expect(toCents('1.234,50')).toBe(123450)
    expect(toCents('7,5')).toBe(750)
    expect(sriDate('05/12/2026')).toBe('2026-12-05')
    expect(sriDate('2026-12-05T10:00')).toBe('2026-12-05')
    expect(sriDate('ayer')).toBeNull()
  })
})

describe('parseInvoiceXml', () => {
  it('lee la factura directa', () => {
    const r = parseInvoiceXml(factura())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.invoice).toMatchObject({
      id: CLAVE,
      number: '001-002-000012345',
      date: '2026-12-05',
      ruc: '1790000000001',
      supplier: 'Farmacia Prueba',
      baseCents: 2000,
      ivaCents: 120,
      totalCents: 2120,
      consumidorFinal: false,
      buyerName: 'CLIENTE DE PRUEBA',
    })
    expect(r.invoice.items).toBe('PARACETAMOL 500MG & VITAMINA C · ALCOHOL ANTISEPTICO')
  })
  it('lee la factura dentro de la autorización (CDATA y texto escapado)', () => {
    const cdata = `<autorizacion><estado>AUTORIZADO</estado><comprobante><![CDATA[${factura()}]]></comprobante></autorizacion>`
    const escaped = `<autorizacion><estado>AUTORIZADO</estado><comprobante>${factura().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</comprobante></autorizacion>`
    for (const x of [cdata, escaped]) {
      const r = parseInvoiceXml(x)
      expect(r.ok && r.invoice.baseCents).toBe(2000)
      expect(r.ok && r.invoice.items).toContain('& VITAMINA C')
    }
  })
  it('marca consumidor final', () => {
    const r = parseInvoiceXml(factura({ buyer: '9999999999999', buyerName: 'CONSUMIDOR FINAL' }))
    expect(r.ok && r.invoice.consumidorFinal).toBe(true)
  })
  it('rechaza pruebas, notas de crédito y otros archivos', () => {
    expect(parseInvoiceXml(factura({ ambiente: '1' }))).toMatchObject({ ok: false, reason: 'pruebas' })
    expect(parseInvoiceXml('<notaCredito id="comprobante"></notaCredito>')).toMatchObject({ ok: false, reason: 'no-factura' })
    expect(parseInvoiceXml('<html>hola</html>')).toMatchObject({ ok: false, reason: 'invalido' })
  })
})

describe('parseSriReport', () => {
  it('lee el reporte con tabulaciones y sin valor sin impuestos (aproximado)', () => {
    const txt = [
      'COMPROBANTE\tSERIE_COMPROBANTE\tRUC_EMISOR\tRAZON_SOCIAL_EMISOR\tFECHA_EMISION\tFECHA_AUTORIZACION\tTIPO_EMISION\tIDENTIFICACION_RECEPTOR\tCLAVE_ACCESO\tNUMERO_AUTORIZACION\tIMPORTE_TOTAL',
      `Factura\t001-002-000012345\t1790000000001\tSUPERMERCADO PRUEBA S.A.\t03/12/2026\t03/12/2026 10:00\tNORMAL\t0900000000\t${CLAVE}\t${CLAVE}\t45.80`,
      `Comprobante de Retención\t001-001-000000001\t1790000000002\tEMPRESA\t04/12/2026\t04/12/2026\tNORMAL\t0900000000\t1\t1\t10.00`,
    ].join('\n')
    const r = parseSriReport(txt)!
    expect(r.skipped).toBe(1)
    expect(r.invoices).toHaveLength(1)
    expect(r.invoices[0]).toMatchObject({ id: CLAVE, date: '2026-12-03', supplier: 'SUPERMERCADO PRUEBA S.A.', baseCents: 4580, approx: true })
  })
  it('usa el valor sin impuestos si viene (CSV con punto y coma)', () => {
    const csv = ['RUC_EMISOR;RAZON_SOCIAL_EMISOR;FECHA_EMISION;CLAVE_ACCESO;VALOR_SIN_IMPUESTOS;IVA;IMPORTE_TOTAL', `1790000000001;ROPA PRUEBA;10/11/2026;${CLAVE};50,00;7,50;57,50`].join('\n')
    const r = parseSriReport(csv)!
    expect(r.invoices[0]).toMatchObject({ baseCents: 5000, ivaCents: 750, totalCents: 5750 })
    expect(r.invoices[0].approx).toBeUndefined()
  })
  it('null si no es el reporte', () => {
    expect(parseSriReport('hola\nmundo')).toBeNull()
  })
})

describe('suggestRubro', () => {
  it('sugiere por el nombre del proveedor y los productos', () => {
    expect(suggestRubro('Farmacia Prueba')).toBe('salud')
    expect(suggestRubro('CORPORACION FAVORITA C.A.')).toBe('alimentacion')
    expect(suggestRubro('UNIDAD EDUCATIVA LOS PINOS')).toBe('educacion')
    expect(suggestRubro('ETAFASHION')).toBe('vestimenta')
    expect(suggestRubro('CNEL EP')).toBe('vivienda')
    expect(suggestRubro('HOSTERIA EL VALLE')).toBe('turismo')
    expect(suggestRubro('GASOLINERA PRIMAX')).toBe('no')
    expect(suggestRubro('COMERCIAL XYZ', 'PAN INTEGRAL Y FRUTAS')).toBe('alimentacion')
    expect(suggestRubro('COMERCIAL XYZ', 'TORNILLOS')).toBe('pendiente')
  })
})

describe('computeRebate', () => {
  it('sin cargas: 7 canastas de $821,80 y 18 %', () => {
    const r = computeRebate(300000, 2026, 0)
    expect(r.limitCents).toBe(575260)
    expect(r.maxRebateCents).toBe(103547)
    expect(r.rebateCents).toBe(54000)
    expect(r.missingCents).toBe(275260)
    expect(r.approxYear).toBe(false)
  })
  it('el tope sube con las cargas y con discapacidad', () => {
    expect(computeRebate(0, 2026, 1).canastas).toBe(9)
    expect(computeRebate(0, 2026, 3).canastas).toBe(14)
    expect(computeRebate(0, 2026, 8).canastas).toBe(20)
    expect(computeRebate(0, 2026, 0, true).canastas).toBe(100)
  })
  it('no pasa del tope', () => {
    const r = computeRebate(900000, 2026, 0)
    expect(r.consideredCents).toBe(575260)
    expect(r.rebateCents).toBe(103547)
    expect(r.missingCents).toBe(0)
  })
  it('año sin datos usa el último conocido y lo avisa', () => {
    expect(computeRebate(100, 2027, 0)).toMatchObject({ approxYear: true, limitCents: 575260 })
  })
})

describe('totalsByRubro', () => {
  it('suma por rubro solo facturas del año, a tu nombre y con rubro', () => {
    const t = totalsByRubro(
      [
        { date: '2026-03-01', baseCents: 1000, category: 'salud', consumidorFinal: false },
        { date: '2026-04-01', baseCents: 500, category: 'salud', consumidorFinal: false },
        { date: '2026-05-01', baseCents: 700, category: 'alimentacion', consumidorFinal: true },
        { date: '2026-06-01', baseCents: 900, category: 'no', consumidorFinal: false },
        { date: '2026-07-01', baseCents: 300, category: 'pendiente', consumidorFinal: false },
        { date: '2025-12-31', baseCents: 999, category: 'salud', consumidorFinal: false },
      ],
      2026,
    )
    expect(t.byRubro.salud).toBe(1500)
    expect(t.byRubro.alimentacion).toBe(0)
    expect(t.totalCents).toBe(1500)
    expect(t.pending).toBe(1)
  })
})
