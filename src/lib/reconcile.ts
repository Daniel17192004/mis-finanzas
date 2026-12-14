import type { StatementTx } from './statement'

/**
 * Concilia el estado de cuenta del banco con lo registrado en Olivo.
 * - Cuadra: mismo monto (±1 centavo), misma dirección y fecha hasta `maxDays` días de diferencia
 *   (las compras con tarjeta suelen aparecer 1 a 3 días después).
 * - Monto distinto: misma fecha (±2 días) y monto parecido (propina, error al escribir).
 * - Solo en el banco / solo en Olivo: lo que sobra.
 * Lo de Olivo fuera del período [from, to] sirve para cuadrar, pero si no cuadra no se reporta
 * (es de otro estado de cuenta).
 */

export interface OlivoItem {
  /** Identificador único, por ejemplo "e:12" (gasto) o "x:3" (ingreso extra). */
  key: string
  date: string
  concept: string
  amountCents: number
  direction: 'out' | 'in'
  /** Fecha aproximada (el sueldo del mes, con fecha día 15): cuadra con cualquier fecha hasta 25 días. */
  flexible?: boolean
}

export interface Match {
  bank: StatementTx
  olivo: OlivoItem
  dayGap: number
}

export interface ReconcileResult {
  matched: Match[]
  /** Parecen el mismo movimiento pero el monto no es igual. */
  different: Match[]
  bankOnly: StatementTx[]
  olivoOnly: OlivoItem[]
  totals: { bankOut: number; bankIn: number; olivoOut: number; olivoIn: number }
}

const DAY = 86_400_000
const FLEX_DAYS = 25

export function daysBetween(a: string, b: string): number {
  return Math.round(Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / DAY)
}

const STOP = new Set(['compra', 'pago', 'de', 'del', 'la', 'el', 'los', 'las', 'con', 'por', 'para', 'tarjeta', 'debito', 'credito', 'transferencia', 'cta', 'nro', 'ref'])

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9ñ]+/)
      .filter((w) => w.length >= 3 && !STOP.has(w)),
  )
}

/** Palabras en común entre la descripción del banco y el concepto de Olivo. */
export function similarity(a: string, b: string): number {
  const wa = words(a)
  let n = 0
  for (const w of words(b)) if (wa.has(w) || [...wa].some((x) => x.length >= 4 && w.length >= 4 && (x.startsWith(w) || w.startsWith(x)))) n++
  return n
}

interface Candidate {
  bi: number
  oi: number
  gap: number
  sim: number
  diff: number
}

function pair(bank: StatementTx[], olivo: OlivoItem[], usedB: Set<number>, usedO: Set<number>, ok: (b: StatementTx, o: OlivoItem) => Candidate | null): Match[] {
  const cands: Candidate[] = []
  bank.forEach((b, bi) => {
    if (usedB.has(bi)) return
    olivo.forEach((o, oi) => {
      if (usedO.has(oi) || o.direction !== b.direction) return
      const c = ok(b, o)
      if (c) cands.push({ ...c, bi, oi })
    })
  })
  // Primero lo más seguro: monto más cercano, fecha más cercana, más palabras en común.
  cands.sort((x, y) => x.diff - y.diff || x.gap - y.gap || y.sim - x.sim)
  const out: Match[] = []
  for (const c of cands) {
    if (usedB.has(c.bi) || usedO.has(c.oi)) continue
    usedB.add(c.bi)
    usedO.add(c.oi)
    out.push({ bank: bank[c.bi], olivo: olivo[c.oi], dayGap: c.gap })
  }
  return out
}

export function reconcile(
  bank: StatementTx[],
  olivo: OlivoItem[],
  opts: { from: string; to: string; maxDays?: number },
): ReconcileResult {
  const maxDays = opts.maxDays ?? 4
  const usedB = new Set<number>()
  const usedO = new Set<number>()

  const matched = pair(bank, olivo, usedB, usedO, (b, o) => {
    const diff = Math.abs(b.amountCents - o.amountCents)
    if (diff > 1) return null
    const gap = daysBetween(b.date, o.date)
    if (gap > (o.flexible ? FLEX_DAYS : maxDays)) return null
    // El sueldo (fecha aproximada) va al final para no quitarle pareja a uno con fecha exacta.
    return { bi: 0, oi: 0, diff, gap: o.flexible ? gap + maxDays + 1 : gap, sim: similarity(b.description, o.concept) }
  })

  const different = pair(bank, olivo, usedB, usedO, (b, o) => {
    if (o.flexible) return null
    const diff = Math.abs(b.amountCents - o.amountCents)
    const big = Math.max(b.amountCents, o.amountCents)
    if (diff > Math.max(200, Math.round(big * 0.1))) return null
    const gap = daysBetween(b.date, o.date)
    if (gap > 2) return null
    const sim = similarity(b.description, o.concept)
    // Con monto distinto se pide algo más: mismo día o alguna palabra en común.
    if (gap > 0 && sim === 0) return null
    return { bi: 0, oi: 0, diff, gap, sim }
  })

  const inPeriod = (o: OlivoItem) => o.date >= opts.from && o.date <= opts.to
  const bankOnly = bank.filter((_, i) => !usedB.has(i))
  const olivoOnly = olivo.filter((o, i) => !usedO.has(i) && inPeriod(o))

  const sum = (xs: { amountCents: number }[]) => xs.reduce((a, x) => a + x.amountCents, 0)
  const reportedOlivo = [...matched, ...different].map((m) => m.olivo).concat(olivoOnly)
  return {
    matched: matched.sort((a, b) => a.bank.date.localeCompare(b.bank.date)),
    different: different.sort((a, b) => a.bank.date.localeCompare(b.bank.date)),
    bankOnly,
    olivoOnly: olivoOnly.sort((a, b) => a.date.localeCompare(b.date)),
    totals: {
      bankOut: sum(bank.filter((t) => t.direction === 'out')),
      bankIn: sum(bank.filter((t) => t.direction === 'in')),
      olivoOut: sum(reportedOlivo.filter((o) => o.direction === 'out')),
      olivoIn: sum(reportedOlivo.filter((o) => o.direction === 'in')),
    },
  }
}

/**
 * Periodo del estado de cuenta: el mes completo si todos los movimientos son del mismo mes;
 * si no (tarjetas que cortan a mitad de mes), de la primera a la última fecha.
 */
export function statementRange(txs: StatementTx[]): { from: string; to: string } | null {
  if (txs.length === 0) return null
  const dates = txs.map((t) => t.date).sort()
  const first = dates[0]
  const last = dates[dates.length - 1]
  if (first.slice(0, 7) === last.slice(0, 7)) {
    const [y, m] = first.split('-').map(Number)
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return { from: `${first.slice(0, 7)}-01`, to: `${first.slice(0, 7)}-${String(days).padStart(2, '0')}` }
  }
  return { from: first, to: last }
}

/** Estado de cuenta de tarjeta de crédito: no trae saldo por movimiento. */
export function isCardStatement(txs: StatementTx[]): boolean {
  return txs.length > 0 && !txs.some((t) => t.balanceCents !== undefined)
}
