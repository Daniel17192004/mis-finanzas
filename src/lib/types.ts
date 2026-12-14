export type Category = 'necesidad' | 'gusto' | 'deuda_ahorro'

export const CATEGORIES: Category[] = ['necesidad', 'gusto', 'deuda_ahorro']

export const CATEGORY_LABEL: Record<Category, string> = {
  necesidad: 'Necesidades',
  gusto: 'Gustos',
  deuda_ahorro: 'Deudas y ahorro',
}

export const CATEGORY_SINGULAR: Record<Category, string> = {
  necesidad: 'Necesidad',
  gusto: 'Gusto',
  deuda_ahorro: 'Deuda-Ahorro',
}

/** Porcentajes de la regla de presupuesto (enteros que suman 100). */
export type BudgetRule = Record<Category, number>

export const DEFAULT_RULE: BudgetRule = { necesidad: 70, gusto: 20, deuda_ahorro: 10 }
