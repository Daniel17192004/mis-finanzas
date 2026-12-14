/**
 * Lee los correos de notificación de los bancos (compras, transferencias)
 * y el correo del rol de pagos, y los convierte en movimientos.
 * Todo es lógica pura: no sabe nada de Gmail ni de la base de datos.
 */
import { parseMoney } from './money'
import type { Category } from './types'

export type MovementType = 'compra' | 'transferencia' | 'retiro' | 'pago' | 'otro'

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  compra: 'Compra',
  transferencia: 'Transferencia',
  retiro: 'Retiro',
  pago: 'Pago',
  otro: 'Movimiento',
}

/** Detalle que se guarda junto al gasto o ingreso importado. */
export interface MovementDetail {
  type: MovementType
  /** Comercio o persona que recibió (o envió) el dinero. */
  counterparty?: string
  /** Ciudad o lugar, si el banco lo dice. */
  place?: string
  /** Hora "HH:MM". */
  time?: string
  /** Banco desde donde salió (o llegó) el dinero. */
  bank?: string
  /** Últimos dígitos de la tarjeta o cuenta: "*061". */
  account?: string
  /** Banco del destinatario (transferencias a otros bancos). */
  toBank?: string
  /** Comisión cobrada (ya incluida en el monto). */
  feeCents?: number
  /** Número de comprobante. */
  reference?: string
  /** Concepto que escribiste en el banco. */
  note?: string
}

export interface BankMovement {
  kind: 'movement'
  /** out: salió dinero (gasto). in: entró dinero (ingreso). */
  direction: 'out' | 'in'
  /** Total que salió o entró, en centavos (incluye la comisión). */
  amountCents: number
  date: string
  detail: MovementDetail
}

export interface PayrollNotice {
  kind: 'payroll'
  /** Mes del rol "AAAA-MM". */
  month: string
}

/** Ahorro programado (por ejemplo, la "Cuenta Más" del Bolivariano): se debita solo cada mes. */
export interface SavingsPlan {
  kind: 'savings'
  amountCents: number
  /** Día del mes en que se debita. */
  day: number
  bank: string
  /** Últimos dígitos de la cuenta de ahorro: "*085". */
  account?: string
  /** Nombre de la cuenta de ahorro ("Cuenta Más"). */
  name: string
}

export type ParsedEmail = BankMovement | PayrollNotice | SavingsPlan

export interface EmailInput {
  from: string
  subject: string
  /** Cuerpo del correo (HTML o texto). */
  body: string
  receivedAt: Date
}

// ---------- Texto ----------

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
  ordm: 'º', ordf: 'ª', deg: '°', iexcl: '¡', iquest: '¿', middot: '·', bull: '•',
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
    }
    return ENTITIES[code] ?? m
  })
}

/** Convierte el HTML del correo en líneas de texto (cada celda o párrafo en su línea). */
export function emailToLines(body: string): string[] {
  const text = /<[a-z!/][^>]*>/i.test(body)
    ? body
        .replace(/<(script|style|head|title)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|td|th|li|h[1-6]|table|tbody|section|header|footer|center)\s*>/gi, '\n')
        .replace(/<(p|div|tr|td|th|li|h[1-6]|table)(\s[^>]*)?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    : body
  return decodeEntities(text)
    .split(/\r?\n/)
    .map((l) => l.replace(/[\s\u00a0\u200b]+/g, ' ').trim())
    .filter((l) => l !== '')
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Busca una etiqueta ("Lugar", "Valor Transferido:") y devuelve su valor:
 * lo que sigue en la misma línea o, si no hay nada, la línea siguiente.
 */
function field(lines: string[], label: string, from = 0, to = lines.length): string | undefined {
  const re = new RegExp(`^${escapeRe(label)}\\s*(?::|$|\\s{2,})\\s*(.*)$`, 'i')
  for (let i = from; i < Math.min(to, lines.length); i++) {
    const m = re.exec(lines[i])
    if (!m) continue
    const rest = m[1].trim()
    if (rest) return rest
    const next = lines[i + 1]
    return next && !next.endsWith(':') ? next : undefined
  }
  return undefined
}

/** "1.00", "1,234.56", "$ 5.00", "1.234,56" → centavos. */
export function parseBankAmount(text: string | undefined): number | null {
  if (!text) return null
  const m = /\d[\d.,]*/.exec(text.replace(/\s+/g, ''))
  if (!m) return null
  let s = m[0].replace(/[.,]$/, '')
  // "1,234" con coma de miles y sin decimales.
  if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '')
  const cents = parseMoney(s)
  return cents !== null && cents > 0 ? cents : null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Fecha y hora en "2026-11-11 22:23:48", "04-11-2026 10:33", "12/12/2026 09:03:04". */
export function parseBankDate(text: string | undefined): { date: string; time?: string } | null {
  if (!text) return null
  let y: number, mo: number, d: number
  const iso = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text)
  const dmy = /(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(text)
  if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (dmy) [d, mo, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])]
  else return null
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null
  const t = /\b(\d{1,2}):(\d{2})(?::\d{2})?\b/.exec(text)
  const time = t && Number(t[1]) < 24 ? `${pad(Number(t[1]))}:${t[2]}` : undefined
  return { date: `${y}-${pad(mo)}-${pad(d)}`, time }
}

function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en'])

/** "FLORES SANCHEZ BETZY" → "Flores Sanchez Betzy". */
export function titleCase(s: string): string {
  return s
    .toLocaleLowerCase('es')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toLocaleUpperCase('es') + w.slice(1)))
    .join(' ')
}

/** Últimos dígitos de una tarjeta o cuenta enmascarada: "**** *061" → "*061", "004XXX6434" → "*6434". */
function lastDigits(s: string | undefined): string | undefined {
  if (!s) return undefined
  const m = /(\d{3,4})\s*$/.exec(s.trim())
  return m ? `*${m[1]}` : undefined
}

/** "AIRBNB * HMRS5TQBCW 4" → "Airbnb"; "UBER *TRIP" → "Uber". */
export function cleanMerchant(raw: string): string {
  const first = raw.split(/\s*\*\s*/)[0].replace(/[\d\s#-]+$/, '').trim()
  return titleCase(first.length >= 2 ? first : raw)
}

// ---------- Bancos ----------

const TITLE_RE = /^(compra|consumo|transferencia|retiro|pago|d[ée]bito|avance|dep[óo]sito|acreditaci[óo]n|recibiste)\b/i
const IN_RE = /recib|acredit|dep[óo]sito|a tu favor|ingreso/i
const MASK_RE = /(?:[*•xX]{2,}[\s*•xX]*)\d{3,4}\b/

function typeFromTitle(title: string): MovementType {
  if (/compra|consumo/i.test(title)) return 'compra'
  if (/transfer/i.test(title)) return 'transferencia'
  if (/retiro|avance/i.test(title)) return 'retiro'
  if (/pago|d[ée]bito/i.test(title)) return 'pago'
  return 'otro'
}

/**
 * Formato "Avisos24" del Banco Bolivariano (y avisos parecidos):
 *   Compra con tarjeta DEBIT CLASICA / 1.00 / USD / AIRBNB * HMRS5TQBCW 4 / **** *061
 *   Lugar / ... / Fecha / 2026-11-11 22:23:48
 */
function parseCardNotice(lines: string[], bank: string, receivedAt: Date): BankMovement | null {
  const ti = lines.findIndex((l) => TITLE_RE.test(l))
  if (ti < 0) return null
  const title = lines[ti]

  // Monto: en las líneas que siguen al título ("1.00" + "USD", "1.00 USD" o "$ 1.00").
  let amountCents: number | null = null
  let ai = -1
  for (let i = ti; i < Math.min(ti + 6, lines.length); i++) {
    const l = i === ti ? title.replace(TITLE_RE, '') : lines[i]
    const m = /^\$?\s*(\d[\d.,]*\d)\s*(?:USD|US\$|dólares)?$/i.exec(l.trim()) ?? /(?:\$|USD)\s*(\d[\d.,]*\d)/i.exec(l) ?? /(\d[\d.,]*\d)\s*USD/i.exec(l)
    if (m) {
      amountCents = parseBankAmount(m[1])
      if (amountCents) {
        ai = i
        break
      }
    }
  }
  if (!amountCents) amountCents = parseBankAmount(field(lines, 'Monto') ?? field(lines, 'Valor'))
  if (!amountCents) return null

  const direction = IN_RE.test(title) ? 'in' : 'out'
  const type = typeFromTitle(title)

  // Comercio: la primera línea después del monto que no sea "USD" ni la tarjeta.
  let counterparty =
    field(lines, 'Comercio') ??
    field(lines, 'Establecimiento') ??
    field(lines, 'Beneficiario') ??
    field(lines, 'Destinatario') ??
    field(lines, 'Ordenante') ??
    field(lines, 'Remitente')
  if (!counterparty && ai >= 0) {
    for (let i = ai + 1; i < Math.min(ai + 4, lines.length); i++) {
      const l = lines[i]
      if (/^(USD|US\$|dólares)$/i.test(l) || MASK_RE.test(l)) continue
      if (/^(titular|lugar|fecha)\b/i.test(l)) break
      counterparty = l
      break
    }
  }

  const maskLine = lines.find((l) => MASK_RE.test(l))
  const account = lastDigits(maskLine?.match(MASK_RE)?.[0])
  const when = parseBankDate(field(lines, 'Fecha') ?? field(lines, 'Fecha y hora') ?? lines.find((l) => parseBankDate(l)?.time))
  const place = field(lines, 'Lugar') ?? field(lines, 'Ciudad')
  const date = when?.date ?? localDate(receivedAt)

  return {
    kind: 'movement',
    direction,
    amountCents,
    date,
    detail: clean({
      type,
      counterparty: counterparty?.trim(),
      place: place ? cleanPlace(place) : undefined,
      time: when?.time,
      bank,
      account,
    }),
  }
}

/** "15-800-5959, UNITED KINGDOM" → "United Kingdom" (quita teléfonos y códigos). */
function cleanPlace(raw: string): string {
  const parts = raw.split(',').map((p) => p.trim()).filter((p) => p && !/^[\d\s+()-]+$/.test(p))
  return titleCase(parts.join(', ') || raw)
}

/**
 * Comprobante de transferencia del Banco Guayaquil:
 *   Datos del Ordenante / Titular Cuenta / No. de Cuenta: 004XXX6434
 *   Datos del Beneficiario / Titular Cuenta / No. de Cuenta / Banco de la Cuenta
 *   Valor Transferido / Valor Comisión / Total Debitado / Concepto / dd/mm/aaaa hh:mm:ss
 */
function parseTransferReceipt(lines: string[], bank: string, receivedAt: Date): BankMovement | null {
  const ti = lines.findIndex((l) => /comprobante de transferencia/i.test(l))
  if (ti < 0) return null
  const bi = lines.findIndex((l) => /datos del beneficiario/i.test(l))
  const transferred = parseBankAmount(field(lines, 'Valor Transferido') ?? field(lines, 'Monto'))
  const total = parseBankAmount(field(lines, 'Total Debitado'))
  const fee = parseBankAmount(field(lines, 'Valor Comisión') ?? field(lines, 'Comisión'))
  const amountCents = total ?? (transferred !== null ? transferred + (fee ?? 0) : null)
  if (!amountCents) return null

  const name = bi >= 0 ? field(lines, 'Titular Cuenta', bi) ?? field(lines, 'Nombre', bi) : field(lines, 'Beneficiario')
  const fromAccount = field(lines, 'No. de Cuenta', 0, bi >= 0 ? bi : lines.length)
  const toBankRaw = bi >= 0 ? field(lines, 'Banco de la Cuenta', bi) ?? field(lines, 'Banco', bi) : undefined
  const interna = /interna/i.test(lines[ti])
  const note = field(lines, 'Concepto')
  const ref = lines.slice(ti, ti + 4).join(' ').match(/comprobante\s*no\.?\s*:?\s*(\d+)/i)?.[1]
  const whenLine = lines.find((l) => /\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}/.test(l)) ?? field(lines, 'Fecha')
  const when = parseBankDate(whenLine)

  return {
    kind: 'movement',
    direction: 'out',
    amountCents,
    date: when?.date ?? localDate(receivedAt),
    detail: clean({
      type: 'transferencia',
      counterparty: name ? titleCase(name.replace(/\.$/, '')) : undefined,
      time: when?.time,
      bank,
      account: lastDigits(fromAccount),
      toBank: toBankRaw ? titleCase(toBankRaw) : interna ? bank : undefined,
      feeCents: fee ?? undefined,
      reference: ref,
      note: note && !/^transferencia a otras/i.test(note) ? note : undefined,
    }),
  }
}

function clean(d: MovementDetail): MovementDetail {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(d)) if (v !== undefined && v !== '') out[k] = v
  return out as unknown as MovementDetail
}

/** "Tu Cuenta Más se ha modificado…": Ahorro mensual $172.00, Día de débito 1 de cada mes. */
function parseSavingsPlan(lines: string[], bank: string): SavingsPlan | null {
  if (!lines.some((l) => /ahorro programado/i.test(l))) return null
  const amountCents = parseBankAmount(field(lines, 'Ahorro mensual') ?? field(lines, 'Monto'))
  const day = Number(/\d{1,2}/.exec(field(lines, 'Día de débito') ?? '')?.[0])
  if (!amountCents || !(day >= 1 && day <= 31)) return null
  const nameMatch = lines.map((l) => /\b(cuenta [a-záéíóú]+)\b/i.exec(l)?.[1]).find((n) => n && !/cuenta d[ée]bito/i.test(n))
  const accountLine = lines.findIndex((l) => /^n[º°o.]* ?de cuenta/i.test(l))
  const accountRaw = accountLine >= 0 ? field(lines, lines[accountLine].replace(/[:\s]+$/, '')) : undefined
  return {
    kind: 'savings',
    amountCents,
    day,
    bank,
    account: lastDigits(accountRaw),
    name: nameMatch ? titleCase(nameMatch) : 'Ahorro programado',
  }
}

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
}

function parsePayroll(lines: string[], subject: string, receivedAt: Date): PayrollNotice | null {
  const all = [subject, ...lines].join('\n')
  const m = /per[íi]odo\s*:?\s*([a-záéíóú]+)\s+(?:de(?:l)?\s+)?(\d{4})/i.exec(all) ?? /\b([a-z]+)\s+(?:de(?:l)?\s+)?(\d{4})\b/i.exec(subject)
  const mo = m ? MONTHS[m[1].toLowerCase()] : undefined
  if (m && mo) return { kind: 'payroll', month: `${m[2]}-${pad(mo)}` }
  return { kind: 'payroll', month: localDate(receivedAt).slice(0, 7) }
}

export function detectBank(from: string, lines: string[]): string | null {
  const head = `${from}\n${lines.slice(0, 15).join('\n')}`
  if (/bolivariano|avisos ?24/i.test(head)) return 'Banco Bolivariano'
  if (/banco ?guayaquil|bancoguayaquil/i.test(head)) return 'Banco Guayaquil'
  if (/pichincha/i.test(head)) return 'Banco Pichincha'
  if (/produbanco/i.test(head)) return 'Produbanco'
  if (/pac[íi]fico/i.test(from)) return 'Banco del Pacífico'
  return null
}

/** Lee un correo. Devuelve null si no es un movimiento ni un rol de pagos. */
export function parseBankEmail(email: EmailInput): ParsedEmail | null {
  const lines = emailToLines(email.body)
  const bank = detectBank(email.from, lines)
  if (!bank) {
    const isPayroll = /rol(es)? de pagos?/i.test(`${email.from}\n${email.subject}\n${lines.slice(0, 20).join('\n')}`)
    return isPayroll ? parsePayroll(lines, email.subject, email.receivedAt) : null
  }
  return parseSavingsPlan(lines, bank) ?? parseTransferReceipt(lines, bank, email.receivedAt) ?? parseCardNotice(lines, bank, email.receivedAt)
}

/** Búsqueda de Gmail que trae los correos que sabemos leer. */
export function gmailQuery(afterDate: Date): string {
  const after = Math.floor(afterDate.getTime() / 1000)
  return `after:${after} {from:bolivariano from:avisos24 from:bancoguayaquil from:"banco guayaquil" "comprobante de transferencia" "compra con tarjeta" "rol de pagos" "roles de pago" "ahorro programado"}`
}

// ---------- Propuesta para la app ----------

const NEED_RE = /supermaxi|megamaxi|comisariato|tia\b|akí|aki\b|gran aki|coral|santa maria|farmacia|fybeca|sana sana|pharmacys|cruz azul|gasolin|primax|petroecuador|terpel|mobil|shell|uber|cabify|indriver|didi|metrov[íi]a|cnt|claro|movistar|tuenti|netlife|interagua|cnel|eléctrica|agua|hospital|cl[íi]nica|laboratorio|veris|seguro|colegio|universidad|escuela|librer|ferreter|kywi|mercado|panader/i
const WANT_RE = /airbnb|netflix|spotify|disney|hbo|max\b|prime video|amazon|apple\.com|itunes|google play|steam|playstation|xbox|cine|supercines|cinemark|kfc|mc ?donald|burger|pizza|domino|starbucks|sweet|juan valdez|restaur|bar\b|discoteca|pedidosya|rappi|uber ?eats|tinder|shein|temu|aliexpress|zara|bershka|de prati|etafashion|hotel|booking|despegar|latam|avianca/i

/** Categoría sugerida por el nombre del comercio. */
export function suggestCategory(detail: MovementDetail): Category {
  const who = `${detail.counterparty ?? ''} ${detail.note ?? ''}`
  if (WANT_RE.test(who)) return 'gusto'
  if (NEED_RE.test(who)) return 'necesidad'
  return detail.type === 'transferencia' ? 'necesidad' : 'gusto'
}

/** Concepto corto para la lista de gastos (máximo 60 letras). */
export function suggestConcept(m: BankMovement): string {
  const d = m.detail
  let c: string
  if (d.type === 'compra') c = d.counterparty ? cleanMerchant(d.counterparty) : 'Compra con tarjeta'
  else if (d.type === 'transferencia') {
    const name = d.counterparty?.split(' ').slice(0, 3).join(' ')
    c = m.direction === 'in' ? `Transferencia de ${name ?? 'otra cuenta'}` : `Transferencia a ${name ?? 'otra cuenta'}`
  } else c = d.counterparty ? `${MOVEMENT_LABEL[d.type]} ${cleanMerchant(d.counterparty)}` : MOVEMENT_LABEL[d.type]
  return c.slice(0, 60)
}

/** Resumen de una línea: "Compra · Bolivariano *061 · 22:23". */
export function detailSummary(d: MovementDetail): string {
  const bank = d.bank ? d.bank.replace(/^Banco (del? )?/i, '') : undefined
  return [MOVEMENT_LABEL[d.type], [bank, d.account].filter(Boolean).join(' '), d.time].filter(Boolean).join(' · ')
}
