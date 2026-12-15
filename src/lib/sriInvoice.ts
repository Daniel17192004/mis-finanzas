/**
 * Facturas electrónicas del SRI (Ecuador) y gastos personales para el Impuesto a la Renta.
 * - Lee el XML que llega al correo con cada factura (o que se descarga de SRI en línea).
 * - Lee el reporte de "comprobantes electrónicos recibidos" (TXT) de SRI en línea.
 * - Sugiere el rubro (vivienda, alimentación, salud, educación, vestimenta, turismo).
 * - Calcula la rebaja estimada del Impuesto a la Renta.
 * Todo se hace en el teléfono. Es una ayuda: lo que vale es lo que el SRI tiene registrado.
 */

export type SriRubro = 'vivienda' | 'alimentacion' | 'salud' | 'educacion' | 'vestimenta' | 'turismo'
/** "no": no es gasto personal (gasolina, ferretería…). "pendiente": falta elegir. */
export type SriCategory = SriRubro | 'no' | 'pendiente'

export const RUBROS: SriRubro[] = ['vivienda', 'alimentacion', 'salud', 'educacion', 'vestimenta', 'turismo']

export const RUBRO_LABEL: Record<SriCategory, string> = {
  vivienda: 'Vivienda',
  alimentacion: 'Alimentación',
  salud: 'Salud',
  educacion: 'Educación, arte y cultura',
  vestimenta: 'Vestimenta',
  turismo: 'Turismo',
  no: 'No es gasto personal',
  pendiente: 'Sin rubro',
}

export const RUBRO_HINT: Record<SriRubro, string> = {
  vivienda: 'Arriendo, alícuotas, predial, intereses del crédito de vivienda, luz, agua y teléfono.',
  alimentacion: 'Supermercado, mercado, panadería y comida (sin bebidas alcohólicas).',
  salud: 'Médicos, farmacia, exámenes, seguro médico, lentes y odontología.',
  educacion: 'Pensiones, matrículas, útiles, libros, uniformes escolares y cursos de arte.',
  vestimenta: 'Ropa y calzado.',
  turismo: 'Hoteles, tours y agencias de viajes dentro del Ecuador.',
}

export interface ParsedInvoice {
  /** Clave de acceso (49 dígitos): identifica la factura. */
  id: string
  /** "001-002-000012345" */
  number: string
  date: string
  ruc: string
  supplier: string
  buyerId: string
  buyerName: string
  /** Sin IVA ni ICE: es lo que cuenta para gastos personales. */
  baseCents: number
  ivaCents: number
  totalCents: number
  /** Primeros productos o servicios de la factura. */
  items: string
  /** A "consumidor final": no sirve para gastos personales. */
  consumidorFinal: boolean
  /** Valor sin IVA estimado (el reporte no lo traía). */
  approx?: boolean
}

export type ParseResult =
  | { ok: true; invoice: ParsedInvoice }
  | { ok: false; reason: 'no-factura' | 'pruebas' | 'invalido'; message: string }

// ---------- XML ----------

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}

function tag(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml)
  if (!m) return undefined
  const inner = m[1].replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, '$1')
  return decodeEntities(inner).trim()
}

function tagsAll(xml: string, name: string): string[] {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g')
  return [...xml.matchAll(re)].map((m) => decodeEntities(m[1]).trim())
}

/** "12.50" o "12,50" → 1250 centavos. */
export function toCents(v: string | undefined): number {
  if (!v) return 0
  let s = v.replace(/[^\d.,-]/g, '')
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  else if (s.includes(',')) s = s.replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/** "05/12/2026" → "2026-12-05". También acepta "2026-12-05". */
export function sriDate(v: string | undefined): string | null {
  if (!v) return null
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v.trim())
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim())
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

const CONSUMIDOR_FINAL = /^9{10,13}$/

/** Lee el XML de una factura electrónica (con o sin el sobre de autorización del SRI). */
export function parseInvoiceXml(text: string): ParseResult {
  let xml = text.replace(/^\uFEFF/, '')
  // El SRI envuelve la factura en <autorizacion><comprobante> como CDATA o como texto escapado.
  const comp = /<comprobante>([\s\S]*?)<\/comprobante>/.exec(xml)
  if (comp) {
    const inner = comp[1].trim()
    xml = inner.startsWith('<![CDATA[') ? inner.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1') : decodeEntities(inner)
  }
  if (!/<factura[\s>]/.test(xml)) {
    if (/<(notaCredito|notaDebito|comprobanteRetencion|guiaRemision|liquidacionCompra)[\s>]/.test(xml)) {
      return { ok: false, reason: 'no-factura', message: 'No es una factura (es una nota de crédito, retención u otro comprobante).' }
    }
    return { ok: false, reason: 'invalido', message: 'No parece una factura electrónica del SRI.' }
  }
  const info = tag(xml, 'infoTributaria') ?? ''
  const fact = tag(xml, 'infoFactura') ?? ''
  if (tag(info, 'ambiente') === '1') return { ok: false, reason: 'pruebas', message: 'Es una factura de pruebas (no válida).' }
  const date = sriDate(tag(fact, 'fechaEmision'))
  const ruc = tag(info, 'ruc') ?? ''
  if (!date || !ruc) return { ok: false, reason: 'invalido', message: 'A la factura le falta la fecha o el RUC.' }
  const estab = tag(info, 'estab') ?? '000'
  const pto = tag(info, 'ptoEmi') ?? '000'
  const sec = tag(info, 'secuencial') ?? '0'
  const number = `${estab}-${pto}-${sec.padStart(9, '0')}`
  const clave = (tag(info, 'claveAcceso') ?? '').replace(/\D/g, '')
  const id = clave.length >= 40 ? clave : `${ruc}-${number}`
  const totals = tag(fact, 'totalConImpuestos') ?? ''
  let ivaCents = 0
  for (const t of tagsAll(totals, 'totalImpuesto')) if (tag(t, 'codigo') === '2') ivaCents += toCents(tag(t, 'valor'))
  const baseCents = toCents(tag(fact, 'totalSinImpuestos'))
  const totalCents = toCents(tag(fact, 'importeTotal'))
  const buyerId = (tag(fact, 'identificacionComprador') ?? '').trim()
  const buyerName = tag(fact, 'razonSocialComprador') ?? ''
  const items = tagsAll(tag(xml, 'detalles') ?? '', 'descripcion').slice(0, 4).join(' · ').slice(0, 160)
  return {
    ok: true,
    invoice: {
      id,
      number,
      date,
      ruc,
      supplier: (tag(info, 'nombreComercial') || tag(info, 'razonSocial') || 'Proveedor').slice(0, 80),
      buyerId,
      buyerName: buyerName.slice(0, 80),
      baseCents,
      ivaCents,
      totalCents: totalCents || baseCents + ivaCents,
      items,
      consumidorFinal: CONSUMIDOR_FINAL.test(buyerId) || /consumidor final/i.test(buyerName),
    },
  }
}

// ---------- Reporte de SRI en línea ----------

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

/**
 * Reporte de comprobantes recibidos (TXT o CSV de SRI en línea). Busca las columnas por su nombre,
 * así que no importa el orden. Si no trae el valor sin impuestos, se usa el total (marcado como aproximado).
 */
export function parseSriReport(text: string): { invoices: ParsedInvoice[]; skipped: number } | null {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  const hi = lines.findIndex((l) => /ruc_?emisor/i.test(norm(l)) && /(clave_?acceso|serie_?comprobante|numero_?autorizacion)/i.test(norm(l)))
  if (hi < 0) return null
  const sep = lines[hi].includes('\t') ? '\t' : lines[hi].includes(';') ? ';' : lines[hi].includes('|') ? '|' : ','
  const head = lines[hi].split(sep).map(norm)
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h))
  const c = {
    tipo: col('comprobante', 'tipo_comprobante', 'tipo_de_comprobante'),
    serie: col('serie_comprobante', 'numero_comprobante', 'serie'),
    ruc: col('ruc_emisor'),
    name: col('razon_social_emisor', 'nombre_emisor', 'razon_social'),
    date: col('fecha_emision'),
    buyer: col('identificacion_receptor', 'identificacion_comprador'),
    clave: col('clave_acceso'),
    base: col('valor_sin_impuestos', 'total_sin_impuestos', 'subtotal', 'base_imponible'),
    iva: col('iva', 'valor_iva'),
    total: col('importe_total', 'valor_total', 'total'),
  }
  if (c.ruc < 0 || c.date < 0 || (c.total < 0 && c.base < 0)) return null
  const invoices: ParsedInvoice[] = []
  let skipped = 0
  for (const line of lines.slice(hi + 1)) {
    const f = line.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''))
    const get = (i: number) => (i >= 0 ? f[i] ?? '' : '')
    const tipo = norm(get(c.tipo))
    if (c.tipo >= 0 && tipo && !tipo.startsWith('factura')) {
      skipped++
      continue
    }
    const date = sriDate(get(c.date))
    const ruc = get(c.ruc).replace(/\D/g, '')
    if (!date || !ruc) {
      skipped++
      continue
    }
    const total = toCents(get(c.total))
    const iva = toCents(get(c.iva))
    const hasBase = c.base >= 0 && get(c.base) !== ''
    const base = hasBase ? toCents(get(c.base)) : c.iva >= 0 && get(c.iva) !== '' ? total - iva : total
    const number = get(c.serie) || '—'
    const clave = get(c.clave).replace(/\D/g, '')
    const buyerId = get(c.buyer)
    invoices.push({
      id: clave.length >= 40 ? clave : `${ruc}-${number}-${date}`,
      number,
      date,
      ruc,
      supplier: (get(c.name) || 'Proveedor').slice(0, 80),
      buyerId,
      buyerName: '',
      baseCents: base,
      ivaCents: hasBase ? Math.max(0, total - base) : iva,
      totalCents: total || base,
      items: '',
      consumidorFinal: CONSUMIDOR_FINAL.test(buyerId),
      ...(hasBase || (c.iva >= 0 && get(c.iva) !== '') ? {} : { approx: true }),
    })
  }
  return { invoices, skipped }
}

// ---------- Rubro sugerido ----------

const RULES: { cat: SriCategory; re: RegExp }[] = [
  { cat: 'no', re: /\b(gasolin\w*|combustible|primax|petroecuador|terpel|mobil|shell|lubricant\w*|licor\w*|cervec\w*|discoteca|ferreter\w*|kywi|parqueader\w*|peaje|loteria|casino)\b/ },
  { cat: 'salud', re: /\b(farmac\w*|fybeca|sana ?sana|cruz azul|medicament\w*|clinic\w*|hospital\w*|laborator\w*|medic[oa]s?|consultorio|odontolog\w*|dental|ortodonc\w*|optic\w*|oftalm\w*|salud|saludsa|humana|bmi|confiamed|psicolog\w*|fisioterap\w*|ecograf\w*|rayos x|pediatr\w*|ginecolog\w*)\b/ },
  { cat: 'educacion', re: /\b(escuela|colegio|unidad educativa|universidad|instituto|academia|libreria|libros?|utiles|pension(es)? escolar\w*|matricula|guarderia|centro infantil|educacion|educativ\w*|capacitacion|museo|teatro|conservatorio)\b/ },
  { cat: 'vestimenta', re: /\b(ropa|calzado|zapat\w*|vestimenta|textil\w*|boutique|moda|de ?prati|etafashion|zara|bershka|pull ?and ?bear|h ?& ?m|marathon|adidas|nike|payless|bata|studio f|tennis|camis\w*|pantalon\w*|uniforme\w*)\b/ },
  { cat: 'vivienda', re: /\b(arriendo|arrendamiento|inmobiliari\w*|alicuota\w*|condominio|edificio|cnel|empresa electrica|electrica|interagua|epmaps|agua potable|etapa|emaap\w*|cnt|netlife|claro|conecel|movistar|otecel|tvcable|puntonet|xtrim|predial|municipio|gad municipal)\b/ },
  { cat: 'turismo', re: /\b(hotel\w*|hostal\w*|hosteria\w*|resort|lodge|agencia de viaje\w*|viajes|tours?|turismo|turistic\w*)\b/ },
  { cat: 'alimentacion', re: /\b(supermaxi|megamaxi|corporacion favorita|favorita|el rosado|mi comisariato|comisariato|tia|tiendas industriales asociadas|aki|gran aki|coral|santa maria|tuti|supermercado\w*|minimarket|micromercado|despensa|panader\w*|pasteler\w*|frigorifico|carnic\w*|pescader\w*|frut\w*|verdur\w*|alimento\w*|restaurant\w*|cafeter\w*|pizz\w*|kfc|mcdonald\w*|burger|pollo\w*|asader\w*|comida\w*|marisquer\w*|heladeria|bebidas)\b/ },
]

export function suggestRubro(supplier: string, items = ''): SriCategory {
  const text = norm(`${supplier} ${items}`).replace(/_/g, ' ')
  for (const r of RULES) if (r.re.test(text)) return r.cat
  return 'pendiente'
}

// ---------- Rebaja del Impuesto a la Renta ----------

/**
 * Canasta familiar básica que fija el SRI para cada año fiscal (enero de ese año).
 * Actualizar cada enero (fuentes: SRI, Primicias). Si falta el año, se usa el último conocido.
 */
export const SRI_YEARS: Record<number, { canastaCents: number; source: string }> = {
  2026: { canastaCents: 82180, source: 'Canasta básica de enero de 2026 (USD 821,80), Primicias / SRI' },
}

/** Canastas que se pueden usar según las cargas familiares (0, 1, 2, 3, 4, 5 o más). */
export const CANASTAS_BY_CARGAS = [7, 9, 11, 14, 17, 20]
/** Con discapacidad o enfermedad catastrófica, rara o huérfana (tú o tus cargas). */
export const CANASTAS_SPECIAL = 100
export const REBATE_PCT = 18

export interface Rebate {
  year: number
  /** true si el año no tiene su canasta y se usó la del último año conocido. */
  approxYear: boolean
  canastas: number
  limitCents: number
  /** Gastos que cuentan: los tuyos, hasta el tope. */
  consideredCents: number
  rebateCents: number
  maxRebateCents: number
  /** Lo que falta para llegar al tope (0 si ya llegaste). */
  missingCents: number
}

export function computeRebate(totalCents: number, year: number, cargas: number, special = false): Rebate {
  const known = Object.keys(SRI_YEARS).map(Number).sort((a, b) => a - b)
  const useYear = SRI_YEARS[year] ? year : ([...known].reverse().find((y) => y <= year) ?? known[0])
  const canastas = special ? CANASTAS_SPECIAL : CANASTAS_BY_CARGAS[Math.min(Math.max(0, Math.floor(cargas)), CANASTAS_BY_CARGAS.length - 1)]
  const limitCents = SRI_YEARS[useYear].canastaCents * canastas
  const consideredCents = Math.max(0, Math.min(totalCents, limitCents))
  return {
    year,
    approxYear: useYear !== year,
    canastas,
    limitCents,
    consideredCents,
    rebateCents: Math.round((consideredCents * REBATE_PCT) / 100),
    maxRebateCents: Math.round((limitCents * REBATE_PCT) / 100),
    missingCents: Math.max(0, limitCents - totalCents),
  }
}

export interface InvoiceLike {
  date: string
  baseCents: number
  category: SriCategory
  consumidorFinal: boolean
}

/** Suma por rubro de un año (solo facturas a tu nombre y con rubro). */
export function totalsByRubro(invoices: InvoiceLike[], year: number): { byRubro: Record<SriRubro, number>; totalCents: number; pending: number } {
  const byRubro = Object.fromEntries(RUBROS.map((r) => [r, 0])) as Record<SriRubro, number>
  let pending = 0
  for (const i of invoices) {
    if (!i.date.startsWith(`${year}-`) || i.consumidorFinal) continue
    if (i.category === 'pendiente') pending++
    else if (i.category !== 'no') byRubro[i.category] += i.baseCents
  }
  return { byRubro, totalCents: RUBROS.reduce((a, r) => a + byRubro[r], 0), pending }
}
