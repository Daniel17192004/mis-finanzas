import { CATEGORIES, CATEGORY_LABEL, type BudgetRule, type Category } from './types'
import { formatMoney, formatPercent } from './money'

export interface CategoryBudget {
  category: Category
  percent: number
  targetCents: number
  spentCents: number
  /** meta − real. Positivo: te queda; negativo: te pasaste. */
  diffCents: number
  /** real / meta (0 si la meta es 0 y no hay gasto). */
  ratio: number
  over: boolean
}

/**
 * Reparte `totalCents` según porcentajes usando el método del mayor residuo,
 * para que la suma de las metas sea exactamente el total (sin centavos perdidos).
 */
export function allocateByPercent(totalCents: number, rule: BudgetRule): Record<Category, number> {
  const total = Math.max(0, Math.round(totalCents))
  const raw = CATEGORIES.map((c) => {
    const exact = (total * rule[c]) / 100
    const floor = Math.floor(exact)
    return { c, floor, rest: exact - floor }
  })
  const pctSum = CATEGORIES.reduce((a, c) => a + rule[c], 0)
  const expected = pctSum === 100 ? total : raw.reduce((a, r) => a + Math.round(r.floor + r.rest), 0)
  let leftover = expected - raw.reduce((a, r) => a + r.floor, 0)
  const order = [...raw].sort((a, b) => b.rest - a.rest)
  const out = Object.fromEntries(raw.map((r) => [r.c, r.floor])) as Record<Category, number>
  for (const r of order) {
    if (leftover <= 0) break
    out[r.c] += 1
    leftover -= 1
  }
  return out
}

/** Suma los gastos por categoría. */
export function sumByCategory(expenses: { category: Category; amountCents: number }[]): Record<Category, number> {
  const out: Record<Category, number> = { necesidad: 0, gusto: 0, deuda_ahorro: 0 }
  for (const e of expenses) out[e.category] += e.amountCents
  return out
}

export function computeBudget(netCents: number, rule: BudgetRule, spent: Record<Category, number>): CategoryBudget[] {
  const targets = allocateByPercent(netCents, rule)
  return CATEGORIES.map((category) => {
    const targetCents = targets[category]
    const spentCents = spent[category] ?? 0
    const ratio = targetCents > 0 ? spentCents / targetCents : spentCents > 0 ? Infinity : 0
    return {
      category,
      percent: rule[category],
      targetCents,
      spentCents,
      diffCents: targetCents - spentCents,
      ratio,
      over: spentCents > targetCents,
    }
  })
}

/** Valida la regla: enteros de 0 a 100 que suman exactamente 100. */
export function validateRule(rule: BudgetRule): string | null {
  for (const c of CATEGORIES) {
    const v = rule[c]
    if (!Number.isFinite(v) || !Number.isInteger(v)) return `El porcentaje de ${CATEGORY_LABEL[c].toLowerCase()} debe ser un número entero.`
    if (v < 0) return `El porcentaje de ${CATEGORY_LABEL[c].toLowerCase()} no puede ser negativo.`
    if (v > 100) return `El porcentaje de ${CATEGORY_LABEL[c].toLowerCase()} no puede ser mayor a 100.`
  }
  const sum = CATEGORIES.reduce((a, c) => a + rule[c], 0)
  if (sum !== 100) return `Los porcentajes deben sumar 100 % (ahora suman ${sum} %).`
  return null
}

export type AlertLevel = 'danger' | 'warning' | 'success' | 'info'

export interface BudgetAlert {
  level: AlertLevel
  message: string
}

/** Umbral a partir del cual se avisa que te estás acercando al límite. */
export const WARNING_RATIO = 0.8

/**
 * Genera alertas claras para el mes.
 * - Necesidades y gustos: aviso desde el 80 % y alerta roja si te pasas.
 * - Deudas y ahorro: pasarse de la meta es BUENO (pagas deudas más rápido),
 *   así que se felicita en lugar de alarmar.
 */
export function budgetAlerts(netCents: number, totalSpentCents: number, budgets: CategoryBudget[]): BudgetAlert[] {
  const alerts: BudgetAlert[] = []
  if (netCents > 0 && totalSpentCents > netCents) {
    alerts.push({
      level: 'danger',
      message: `Gastaste ${formatMoney(totalSpentCents - netCents)} más de lo que ganas este mes.`,
    })
  }
  for (const b of budgets) {
    const name = CATEGORY_LABEL[b.category].toLowerCase()
    if (b.category === 'deuda_ahorro') {
      if (b.targetCents > 0 && b.spentCents >= b.targetCents) {
        alerts.push({ level: 'success', message: `¡Bien! Ya cumpliste tu meta de ${name} (${formatPercent(b.ratio)}).` })
      }
      continue
    }
    if (b.targetCents === 0 && b.spentCents > 0) {
      alerts.push({ level: 'danger', message: `Tu presupuesto de ${name} es $0 y llevas ${formatMoney(b.spentCents)}.` })
    } else if (b.over) {
      alerts.push({
        level: 'danger',
        message: `Te pasaste ${formatMoney(-b.diffCents)} en ${name} (${formatPercent(b.ratio)} del presupuesto).`,
      })
    } else if (b.ratio >= WARNING_RATIO) {
      alerts.push({
        level: 'warning',
        message: `Llevas ${formatPercent(b.ratio)} de tu presupuesto de ${name}. Te quedan ${formatMoney(b.diffCents)}.`,
      })
    }
  }
  return alerts
}
