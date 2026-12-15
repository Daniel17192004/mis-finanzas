import type { RiskAnswers } from '../lib/investPlan'
import Dexie, { type EntityTable } from 'dexie'
import type { BudgetRule, Category } from '../lib/types'
import type { MovementDetail } from '../lib/bankEmails'
import type { SriCategory } from '../lib/sriInvoice'

export type { MovementDetail }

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
  /** Respuestas del perfil de inversión (agente de inversión → Plan). */
  investProfile?: RiskAnswers
  /** Gastos personales SRI: cargas familiares (0 a 5 o más) y si hay discapacidad o enfermedad catastrófica. */
  sriCargas?: number
  sriSpecial?: boolean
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
  /** Detalle del banco si vino de un correo. */
  detail?: MovementDetail
  /** Id del correo de Gmail del que se importó. */
  sourceId?: string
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
  /** Aporte a una meta de ahorro. */
  goalId?: number
  /** Cuota de una compra diferida. */
  installmentId?: number
  createdAt: number
  /** Detalle del banco (tipo, a quién, dónde, hora…) si vino de un correo. */
  detail?: MovementDetail
  /** Id del correo de Gmail del que se importó. */
  sourceId?: string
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

/** Meta de ahorro (viaje, carro, estudios…). */
export interface Goal {
  id?: number
  name: string
  targetCents: number
  savedCents: number
  /** Mes en que la quieres tener (opcional), "AAAA-MM". */
  deadline?: string
  createdAt: number
}

/** Compra diferida en cuotas (tarjeta de crédito o crédito directo). */
export interface Installment {
  id?: number
  concept: string
  /** Tarjeta o casa comercial (opcional): "Visa Bolivariano". */
  card?: string
  category: Category
  /** Valor de la compra (sin intereses). */
  totalCents: number
  /** Número de cuotas. */
  months: number
  /** Interés anual (0 = sin intereses). */
  ratePct: number
  /** Mes de la primera cuota, "AAAA-MM". */
  firstMonth: string
  /** Día del mes en que se debita la cuota. */
  day: number
  /** Desde este mes la app registra las cuotas como gasto (no se inventan cuotas de meses anteriores). */
  trackFrom: string
  createdAt: number
}

/** Factura electrónica del SRI (gastos personales). El id es la clave de acceso. */
export interface Invoice {
  id: string
  number: string
  date: string
  ruc: string
  supplier: string
  buyerId: string
  buyerName: string
  /** Sin IVA ni ICE (lo que cuenta para gastos personales). */
  baseCents: number
  ivaCents: number
  totalCents: number
  items: string
  consumidorFinal: boolean
  approx?: boolean
  category: SriCategory
  /** De dónde vino: correo, archivo XML o reporte de SRI en línea. */
  source: 'gmail' | 'archivo' | 'reporte'
  createdAt: number
}

/** Correos de Gmail ya revisados (importados u omitidos), para no proponerlos de nuevo. */
export interface ImportedEmail {
  id: string
  at: number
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
  importedEmails!: EntityTable<ImportedEmail, 'id'>
  goals!: EntityTable<Goal, 'id'>
  installments!: EntityTable<Installment, 'id'>
  invoices!: EntityTable<Invoice, 'id'>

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
    this.version(2).stores({ importedEmails: 'id' })
    this.version(3).stores({ goals: '++id', expenses: '++id, month, date, recurringId, debtPaymentId, fundMovementId, goalId' })
    this.version(4).stores({
      installments: '++id',
      expenses: '++id, month, date, recurringId, debtPaymentId, fundMovementId, goalId, installmentId',
    })
    this.version(5).stores({ invoices: 'id, date' })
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
  'importedEmails',
  'goals',
  'installments',
  'invoices',
] as const

export type TableName = (typeof TABLE_NAMES)[number]

export const db = new FinanzasDB()
