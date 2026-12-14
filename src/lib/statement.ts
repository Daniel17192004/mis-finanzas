import { titleCase } from './bankEmails'

/**
 * Lee las líneas de texto de un estado de cuenta (PDF del banco) y saca los movimientos.
 * Es genérico: busca líneas que empiezan con una fecha y terminan con montos.
 * - Con columna de saldo: el último monto es el saldo y el anterior el movimiento;
 *   si el saldo baja es un cargo y si sube es un abono (lo más confiable).
 * - Sin saldo (tarjeta de crédito): un solo monto; es abono si tiene signo menos,
 *   "CR" o palabras como PAGO, ABONO, DEPÓSITO; si no, es un cargo.
 * Nunca guarda el PDF ni su texto: solo se usa en el teléfono para comparar.
 */

export interface StatementTx {
  date: string
  description: string
  amountCents: number
  /** out: cargo (salió dinero). in: abono (entró dinero). */
  direction: 'out' | 'in'
  balanceCents?: number
}

export interface ParsedStatement {
  txs: StatementTx[]
  openingCents?: number
  closingCents?: number
}

const MONTHS: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Montos con 2 decimales: 1.234,56 · 1,234.56 · 45.20 · -12,00 · 30,00CR · $ 8,50 */
const AMOUNT_RE = /(?<![\d.,/-])(-)?\$?\s?(\d{1,3}(?:[.,]\d{3})+|\d+)[.,](\d{2})(?![\d.,/])(\s?CR\b|\s?DB\b|-(?!\d))?/gi

export function parseAmountToken(raw: string): { cents: number; negative: boolean; credit: boolean } | null {
  const m = new RegExp(AMOUNT_RE.source, 'i').exec(raw)
  if (!m) return null
  const whole = m[2].replace(/[.,\s]/g, '')
  const cents = Number(whole) * 100 + Number(m[3])
  if (!Number.isFinite(cents)) return null
  const suffix = (m[4] ?? '').trim().toUpperCase()
  return { cents, negative: !!m[1] || suffix === '-', credit: suffix === 'CR' }
}

/** Fecha al inicio de la línea. `target` ("AAAA-MM") resuelve el año cuando no viene. */
export function parseLeadingDate(line: string, target: string): { date: string; rest: string } | null {
  const s = line.trimStart()
  const ty = Number(target.slice(0, 4))
  const withYear = (y: number, mo: number, d: number) => {
    if (y < 100) y += 2000
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
    return `${y}-${pad(mo)}-${pad(d)}`
  }
  // El año más cercano al mes que se concilia (un estado de enero puede traer días de diciembre).
  const noYear = (mo: number, d: number) => {
    let best: string | null = null
    for (const y of [ty - 1, ty, ty + 1]) {
      const iso = withYear(y, mo, d)
      if (!iso) return null
      if (best === null || Math.abs(monthsApart(iso.slice(0, 7), target)) < Math.abs(monthsApart(best.slice(0, 7), target))) best = iso
    }
    return best
  }
  let m = /^(\d{4})-(\d{2})-(\d{2})\b/.exec(s)
  if (m) {
    const d = withYear(+m[1], +m[2], +m[3])
    return d ? { date: d, rest: s.slice(m[0].length) } : null
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(s)
  if (m) {
    const d = withYear(+m[3], +m[2], +m[1])
    return d ? { date: d, rest: s.slice(m[0].length) } : null
  }
  m = /^(\d{1,2})[\s/.-]?([a-záé]{3})[a-záé]*\.?(?:[\s/.-]?(\d{4}|\d{2}))?\b/i.exec(s)
  if (m && MONTHS[m[2].toLowerCase()]) {
    const mo = MONTHS[m[2].toLowerCase()]
    const d = m[3] ? withYear(+m[3], mo, +m[1]) : noYear(mo, +m[1])
    return d ? { date: d, rest: s.slice(m[0].length) } : null
  }
  m = /^([a-z]{3})[a-z]*\.?\s(\d{1,2})\b/i.exec(s)
  if (m && MONTHS[m[1].toLowerCase()]) {
    const d = noYear(MONTHS[m[1].toLowerCase()], +m[2])
    return d ? { date: d, rest: s.slice(m[0].length) } : null
  }
  m = /^(\d{1,2})[/-](\d{1,2})\b(?![/-]\d)/.exec(s)
  if (m) {
    const d = noYear(+m[2], +m[1])
    return d ? { date: d, rest: s.slice(m[0].length) } : null
  }
  return null
}

function monthsApart(a: string, b: string): number {
  return (Number(a.slice(0, 4)) - Number(b.slice(0, 4))) * 12 + (Number(a.slice(5, 7)) - Number(b.slice(5, 7)))
}

const CREDIT_WORDS = /\b(pago|abono|dep[oó]sito|deposito|cr[eé]dito|nota de cr|devoluci[oó]n|reverso|transferencia recibida|recibida de|inter[eé]s ganado|acreditaci[oó]n|sueldo|n[oó]mina|rol de pagos)\b/i
const SKIP_RE = /\b(saldo (anterior|inicial|final|actual|al corte|disponible|contable)|total(es)?\b|subtotal|p[aá]gina \d|fecha\s+(descrip|concepto|detalle))/i
const OPENING_RE = /saldo (anterior|inicial)/i
const CLOSING_RE = /saldo (final|actual|al corte)/i

function amountsIn(text: string) {
  return [...text.matchAll(AMOUNT_RE)].map((m) => parseAmountToken(m[0])).filter((a) => a !== null)
}

function cleanDescription(text: string): string {
  return text
    .replace(new RegExp(AMOUNT_RE.source, 'gi'), ' ')
    .replace(/^\s*\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\s+/, ' ') // fecha valor
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–|·:]+|[\s\-–|·:]+$/g, '')
    .slice(0, 80)
}

export function parseStatement(lines: string[], target: string): ParsedStatement {
  const txs: StatementTx[] = []
  let openingCents: number | undefined
  let closingCents: number | undefined
  let prevBalance: number | undefined
  let last: StatementTx | null = null

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) continue
    const amounts = amountsIn(line)

    if (OPENING_RE.test(line) && amounts.length > 0) {
      openingCents = amounts[amounts.length - 1].cents * (amounts[amounts.length - 1].negative ? -1 : 1)
      prevBalance = openingCents
      last = null
      continue
    }
    if (CLOSING_RE.test(line) && amounts.length > 0) {
      closingCents = amounts[amounts.length - 1].cents * (amounts[amounts.length - 1].negative ? -1 : 1)
      last = null
      continue
    }

    const dated = parseLeadingDate(line, target)
    if (!dated || amounts.length === 0 || SKIP_RE.test(line)) {
      // Descripción que sigue en la línea de abajo (sin fecha ni montos).
      if (last && !dated && amounts.length === 0 && line.length <= 60 && !SKIP_RE.test(line)) {
        last.description = `${last.description} ${line}`.slice(0, 80)
      }
      if (dated || amounts.length > 0) last = null
      continue
    }

    // Fecha valor (segunda fecha) al inicio del resto: no es un monto.
    const rest = dated.rest.replace(/^\s*\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?(?=\s)/, ' ')
    const restAmounts = amountsIn(rest)
    if (restAmounts.length === 0) continue
    const description = cleanDescription(rest)
    if (!description) continue
    let tx: StatementTx
    if (restAmounts.length >= 2) {
      // Columnas débito/crédito con 0,00 en la vacía: usar la que tiene valor.
      const cols = restAmounts.slice(0, -1)
      const nonZero = cols.filter((a) => a.cents > 0)
      const mov = nonZero.length > 0 ? nonZero[nonZero.length - 1] : cols[cols.length - 1]
      const byColumn = cols.length >= 2 && nonZero.length === 1 ? (cols.indexOf(mov) === cols.length - 1 ? 'in' : 'out') : null
      const bal = restAmounts[restAmounts.length - 1]
      const balance = bal.cents * (bal.negative ? -1 : 1)
      let direction: 'out' | 'in'
      if (prevBalance !== undefined && Math.abs(prevBalance - mov.cents - balance) <= 1) direction = 'out'
      else if (prevBalance !== undefined && Math.abs(prevBalance + mov.cents - balance) <= 1) direction = 'in'
      else if (byColumn) direction = byColumn
      else direction = mov.negative ? 'out' : mov.credit || CREDIT_WORDS.test(description) ? 'in' : 'out'
      tx = { date: dated.date, description, amountCents: mov.cents, direction, balanceCents: balance }
      prevBalance = balance
    } else {
      const mov = restAmounts[restAmounts.length - 1]
      const direction = mov.negative || mov.credit || CREDIT_WORDS.test(description) ? 'in' : 'out'
      tx = { date: dated.date, description, amountCents: mov.cents, direction }
    }
    if (tx.amountCents <= 0) continue
    txs.push(tx)
    last = tx
  }
  return { txs, openingCents, closingCents }
}

/** Mes ("AAAA-MM") con más movimientos: el período del estado de cuenta. */
export function statementMonth(txs: StatementTx[], fallback: string): string {
  const count = new Map<string, number>()
  for (const t of txs) count.set(t.date.slice(0, 7), (count.get(t.date.slice(0, 7)) ?? 0) + 1)
  let best = fallback
  let n = 0
  for (const [m, c] of count) if (c > n) [best, n] = [m, c]
  return best
}

const LEAD_RE = /^(?:(?:compra|consumo|pos|pago|d[eé]bito|debito|nota de d[eé]bito|nota de cr[eé]dito|n\/?d|n\/?c|trf|transf\.?|transferencia(?: recibida| enviada| interbancaria)?|de|a|en|con tarjeta|tarjeta|tc|td|internacional|nacional)\b[\s.:\-/]*)+/i

/** Concepto corto para Olivo: "COMPRA SUPERMAXI NORTE 0045" → "Supermaxi Norte". */
export function statementConcept(description: string): string {
  let d = description.replace(/\s+/g, ' ').trim()
  const stripped = d.replace(LEAD_RE, '').trim()
  if (stripped.length >= 2) d = stripped
  d = d
    .split(/\s*\*\s*/)[0]
    .replace(/(?:\s+(?:ref|nro|no|doc|comp|aut)\b\.?:?\s*\S+)+$/i, '')
    .replace(/[\s#\-:]*\d[\d\s#\-:]*$/, '')
    .trim()
  return (titleCase(d.length >= 2 ? d : description) || 'Movimiento del banco').slice(0, 60)
}
