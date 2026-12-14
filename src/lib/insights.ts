import { daysInMonth, monthOfISO, type MonthKey } from './months'
import type { Category } from './types'

/** Lo mínimo de un gasto que se necesita para los cálculos del mes. */
export interface InsightExpense {
  date: string
  concept: string
  amountCents: number
  category: Category
  kind: 'fijo' | 'variable'
}

export interface MonthInsights {
  /** Gastos ya ocurridos (fecha hasta hoy). */
  spentSoFarCents: number
  /** Promedio diario de gastos variables hasta hoy. */
  dailyAvgCents: number
  /** Cuánto vas a gastar al final del mes si sigues a este ritmo (fijos completos + variables proyectados). */
  projectedCents: number
  /** Días que quedan del mes, contando hoy. */
  daysLeft: number
  /** Gastos fijos del mes que todavía no llegan (fecha después de hoy), del más cercano al más lejano. */
  upcoming: InsightExpense[]
  upcomingCents: number
  /** El gasto más grande ya ocurrido. */
  biggest?: InsightExpense
  /** El concepto en que más gastaste (sumando todos sus gastos). */
  topConcept?: { concept: string; cents: number; count: number }
}

/**
 * Resumen "inteligente" del mes: ritmo de gasto, proyección al cierre y pagos que vienen.
 * Solo tiene sentido para el mes actual; para meses pasados todo "ya ocurrió".
 */
export function monthInsights(expenses: InsightExpense[], month: MonthKey, today: string): MonthInsights {
  const total = daysInMonth(month)
  const todayMonth = monthOfISO(today)
  // Día "transcurrido" del mes: el mes completo si ya pasó, 0 si es futuro.
  const elapsed = todayMonth > month ? total : todayMonth < month ? 0 : Number(today.slice(8, 10))
  const done = expenses.filter((e) => todayMonth > month || (todayMonth === month && e.date <= today))
  const pending = expenses.filter((e) => !done.includes(e))

  const spentSoFarCents = done.reduce((a, e) => a + e.amountCents, 0)
  const variableSoFar = done.filter((e) => e.kind === 'variable').reduce((a, e) => a + e.amountCents, 0)
  const fixedAll = expenses.filter((e) => e.kind === 'fijo').reduce((a, e) => a + e.amountCents, 0)
  const pendingVariable = pending.filter((e) => e.kind === 'variable').reduce((a, e) => a + e.amountCents, 0)
  const dailyAvgCents = elapsed > 0 ? Math.round(variableSoFar / elapsed) : 0
  const projectedVariable = elapsed > 0 ? Math.round((variableSoFar / elapsed) * total) : 0
  const projectedCents = fixedAll + Math.max(projectedVariable, variableSoFar) + pendingVariable

  const upcoming = pending.filter((e) => e.kind === 'fijo').sort((a, b) => a.date.localeCompare(b.date))
  const upcomingCents = upcoming.reduce((a, e) => a + e.amountCents, 0)

  let biggest: InsightExpense | undefined
  const byConcept = new Map<string, { concept: string; cents: number; count: number }>()
  for (const e of done) {
    if (!biggest || e.amountCents > biggest.amountCents) biggest = e
    const key = e.concept.trim().toLowerCase()
    const cur = byConcept.get(key) ?? { concept: e.concept.trim(), cents: 0, count: 0 }
    cur.cents += e.amountCents
    cur.count++
    byConcept.set(key, cur)
  }
  let topConcept: MonthInsights['topConcept']
  for (const c of byConcept.values()) if (!topConcept || c.cents > topConcept.cents) topConcept = c

  return {
    spentSoFarCents,
    dailyAvgCents,
    projectedCents,
    daysLeft: Math.max(0, total - elapsed + (elapsed > 0 && elapsed < total ? 1 : 0)),
    upcoming,
    upcomingCents,
    biggest,
    topConcept,
  }
}

/** Busca gastos por concepto, comercio, lugar o a quién (sin tildes ni mayúsculas). */
export function matchesSearch(text: string, query: string): boolean {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
  const q = norm(query.trim())
  if (!q) return true
  const t = norm(text)
  return q.split(/\s+/).every((w) => t.includes(w))
}
