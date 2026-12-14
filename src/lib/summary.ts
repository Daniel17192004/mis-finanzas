import { budgetAlerts, computeBudget, sumByCategory, type BudgetAlert, type CategoryBudget } from './budget'
import { compareStrategies, type DebtInput, type Strategy } from './debts'
import { computeNetIncome, type AmountItem } from './income'
import { addMonths, type MonthKey } from './months'
import { CATEGORIES, type BudgetRule, type Category } from './types'

export interface MonthSummary {
  grossCents: number
  deductionsCents: number
  extrasCents: number
  netCents: number
  spentCents: number
  availableCents: number
  /** gastado / neto */
  spentRatio: number
  byCategory: Record<Category, number>
  budgets: CategoryBudget[]
  alerts: BudgetAlert[]
}

export function summarizeMonth(
  income: { grossCents: number; deductions: AmountItem[] } | undefined,
  extras: AmountItem[],
  expenses: { category: Category; amountCents: number }[],
  rule: BudgetRule,
): MonthSummary {
  const net = computeNetIncome(income?.grossCents ?? 0, income?.deductions ?? [], extras)
  const byCategory = sumByCategory(expenses)
  const spentCents = CATEGORIES.reduce((a, c) => a + byCategory[c], 0)
  const budgets = computeBudget(net.netCents, rule, byCategory)
  return {
    ...net,
    spentCents,
    availableCents: net.netCents - spentCents,
    spentRatio: net.netCents > 0 ? spentCents / net.netCents : 0,
    byCategory,
    budgets,
    alerts: budgetAlerts(net.netCents, spentCents, budgets),
  }
}

export interface MonthComparison {
  spentDeltaCents: number
  netDeltaCents: number
  byCategory: Record<Category, number>
  /** Variación porcentual del gasto total (null si el mes anterior no tuvo gastos). */
  spentChangeRatio: number | null
}

/** Compara un mes contra el anterior: positivo = gastaste más. */
export function compareMonthSummaries(current: MonthSummary, previous: MonthSummary): MonthComparison {
  const byCategory = Object.fromEntries(
    CATEGORIES.map((c) => [c, current.byCategory[c] - previous.byCategory[c]]),
  ) as Record<Category, number>
  return {
    spentDeltaCents: current.spentCents - previous.spentCents,
    netDeltaCents: current.netCents - previous.netCents,
    byCategory,
    spentChangeRatio: previous.spentCents > 0 ? (current.spentCents - previous.spentCents) / previous.spentCents : null,
  }
}

export interface DebtOverview {
  totalCents: number
  count: number
  strategy: Strategy
  feasible: boolean
  months: number
  /** Mes estimado en que terminas de pagar todo (null si no hay deudas o no es posible). */
  freedomMonth: MonthKey | null
}

/** Total de deuda y fecha de libertad usando la estrategia recomendada con el extra planeado. */
export function debtOverview(debts: DebtInput[], extraCents: number, fromMonth: MonthKey): DebtOverview {
  const active = debts.filter((d) => d.balanceCents > 0)
  const totalCents = active.reduce((a, d) => a + d.balanceCents, 0)
  if (active.length === 0) {
    return { totalCents: 0, count: 0, strategy: 'avalanche', feasible: true, months: 0, freedomMonth: null }
  }
  const c = compareStrategies(active, extraCents)
  const plan = c[c.recommended]
  return {
    totalCents,
    count: active.length,
    strategy: c.recommended,
    feasible: plan.feasible,
    months: plan.months,
    freedomMonth: plan.feasible ? addMonths(fromMonth, plan.months) : null,
  }
}
