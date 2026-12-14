import Dexie, { type EntityTable } from 'dexie'
import type { BudgetRule, Category } from '../lib/types'

export type Theme = 'system' | 'light' | 'dark'
export type ExpenseKind = 'fijo' | 'variable'

export interface Deduction {
  label: string
  amountCents: number
}

export interface IncomeTemplate {
  grossCents: number
  deductions: Deduction[]
}

/** Respuestas del cuestionario inicial del asesor. */
export interface Profile {
  name: string
  dependents: number
  incomeType: 'fijo' | 'variable'
  goal: 'deudas' | 'ahorro' | 'meta' | 'orden'
  completedAt: string
}

export interface Settings {
  id: 'app'
  rule: BudgetRule
  income: IncomeTemplate
  /** Primer mes en que se usó la app: no se generan gastos fijos antes de este. */
  firstMonth: string
  emergencyMonths: number
  emergencySavedCents: number
  /** Aporte mensual planeado al fondo de emergencia (para estimar cuándo llegas). */
  emergencyMonthlyCents: number
  debtExtraCents: number
  theme: Theme
  createdAt: string
  /** Sin perfil, la app muestra el cuestionario de bienvenida. */
  profile?: Profile
}

/** Ingreso de un mes concreto (copia del sueldo/descuentos vigentes ese mes). */
export interface MonthIncome {
  month: string
  grossCents: number
  deductions: Deduction[]
}

export interface ExtraIncome {
  id?: number
  month: string
  date: string
  concept: string
  amountCents: number
}

export interface RecurringExpense {
  id?: number
  concept: string
  amountCents: number
  category: Category
  /** Día del mes en que se registra (1-31; se ajusta en meses cortos). */
  day: number
  active: boolean
}

export interface Expense {
  id?: number
  month: string
  date: string
  concept: string
  amountCents: number
  category: Category
  kind: ExpenseKind
  recurringId?: number
  debtPaymentId?: number
  fundMovementId?: number
  createdAt: number
}

export interface Debt {
  id?: number
  creditor: string
  balanceCents: number
  minPaymentCents: number
  annualRatePct: number
  originalBalanceCents: number
  createdAt: string
}

export interface DebtPayment {
  id?: number
  debtId: number
  date: string
  amountCents: number
  /** Cuánto bajó realmente el saldo (puede ser menor si pagaste de más). */
  appliedCents: number
  expenseId?: number
}

export interface FundMovement {
  id?: number
  date: string
  /** Positivo: aporte. Negativo: retiro. */
  amountCents: number
  expenseId?: number
}

/** Meses en que ya se generaron los gastos fijos (para no duplicarlos). */
export interface InitializedMonth {
  month: string
}

export class FinanzasDB extends Dexie {
  settings!: EntityTable<Settings, 'id'>
  monthIncomes!: EntityTable<MonthIncome, 'month'>
  extraIncomes!: EntityTable<ExtraIncome, 'id'>
  recurring!: EntityTable<RecurringExpense, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  debts!: EntityTable<Debt, 'id'>
  debtPayments!: EntityTable<DebtPayment, 'id'>
  fundMovements!: EntityTable<FundMovement, 'id'>
  initializedMonths!: EntityTable<InitializedMonth, 'month'>

  constructor(name = 'mis-finanzas') {
    super(name)
    this.version(1).stores({
      settings: 'id',
      monthIncomes: 'month',
      extraIncomes: '++id, month',
      recurring: '++id',
      expenses: '++id, month, date, recurringId, debtPaymentId, fundMovementId',
      debts: '++id',
      debtPayments: '++id, debtId, date',
      fundMovements: '++id, date',
      initializedMonths: 'month',
    })
  }
}

export const TABLE_NAMES = [
  'settings',
  'monthIncomes',
  'extraIncomes',
  'recurring',
  'expenses',
  'debts',
  'debtPayments',
  'fundMovements',
  'initializedMonths',
] as const

export type TableName = (typeof TABLE_NAMES)[number]

export const db = new FinanzasDB()
