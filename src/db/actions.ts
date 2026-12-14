import type { BudgetRule, Category } from '../lib/types'
import { applyPayment } from '../lib/debts'
import { compareMonths, dateInMonth, monthOfISO } from '../lib/months'
import { cuotaForMonth } from '../lib/installments'
import { cuotaConcept } from './recurring'
import type { Debt, Expense, ExpenseKind, FinanzasDB, Goal, IncomeTemplate, Installment, MovementDetail, Profile, RecurringExpense, Settings } from './schema'

export class UserError extends Error {}

/** Dexie devuelve la clave nueva como opcional en los tipos; aquí la exigimos. */
function must(id: number | undefined): number {
  if (id === undefined) throw new Error('No se pudo guardar el registro.')
  return id
}

async function getSettings(database: FinanzasDB): Promise<Settings> {
  const s = await database.settings.get('app')
  if (!s) throw new UserError('La app todavía no está lista. Recarga la página.')
  return s
}

export async function updateSettings(database: FinanzasDB, patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  await database.settings.update('app', patch)
}

export async function updateRule(database: FinanzasDB, rule: BudgetRule): Promise<void> {
  await database.settings.update('app', { rule: { ...rule } })
}

// ---------- Gastos ----------

export interface ExpenseInput {
  concept: string
  amountCents: number
  category: Category
  date: string
  kind: ExpenseKind
  detail?: MovementDetail
  sourceId?: string
}

/**
 * Agrega un gasto. Si es fijo, también crea la plantilla para que se repita
 * automáticamente desde el mes siguiente.
 */
export async function addExpense(database: FinanzasDB, input: ExpenseInput): Promise<number> {
  return must(await database.transaction('rw', database.expenses, database.recurring, async () => {
    let recurringId: number | undefined
    if (input.kind === 'fijo') {
      recurringId = await database.recurring.add({
        concept: input.concept,
        amountCents: input.amountCents,
        category: input.category,
        day: Number(input.date.slice(8, 10)),
        active: true,
      })
    }
    return database.expenses.add({
      ...input,
      month: monthOfISO(input.date),
      recurringId,
      createdAt: Date.now(),
    })
  }))
}

export async function updateExpense(database: FinanzasDB, id: number, input: ExpenseInput): Promise<void> {
  await database.transaction('rw', database.expenses, async () => {
    const current = await database.expenses.get(id)
    if (!current) throw new UserError('Ese gasto ya no existe.')
    if (current.debtPaymentId !== undefined || current.fundMovementId !== undefined || current.goalId !== undefined) {
      throw new UserError('Este gasto viene de un pago de deuda o de un aporte de ahorro. Edítalo desde su sección.')
    }
    if (current.installmentId !== undefined) {
      throw new UserError('Esta es la cuota de una compra diferida. Se maneja desde Deudas → Diferidos.')
    }
    await database.expenses.update(id, {
      concept: input.concept,
      amountCents: input.amountCents,
      category: input.category,
      date: input.date,
      month: monthOfISO(input.date),
      kind: current.recurringId !== undefined ? 'fijo' : input.kind,
    })
  })
}

/** Borra un gasto. Si era un pago de deuda o un aporte al fondo, revierte el saldo. */
export async function deleteExpense(database: FinanzasDB, id: number): Promise<void> {
  const e = await database.expenses.get(id)
  if (!e) return
  if (e.debtPaymentId !== undefined) return deleteDebtPayment(database, e.debtPaymentId)
  if (e.fundMovementId !== undefined) return deleteFundMovement(database, e.fundMovementId)
  if (e.goalId !== undefined) {
    // Quitar el aporte también baja lo ahorrado en la meta.
    const goalId = e.goalId
    await database.transaction('rw', database.goals, database.expenses, async () => {
      const g = await database.goals.get(goalId)
      if (g) await database.goals.update(goalId, { savedCents: Math.max(0, g.savedCents - e.amountCents) })
      await database.expenses.delete(id)
    })
    return
  }
  await database.expenses.delete(id)
}

// ---------- Gastos fijos (plantillas) ----------

export async function addRecurring(
  database: FinanzasDB,
  input: Omit<RecurringExpense, 'id' | 'active'>,
  currentMonth: string,
): Promise<number> {
  return must(await database.transaction('rw', [database.recurring, database.expenses, database.initializedMonths], async () => {
    const id = await database.recurring.add({ ...input, active: true })
    // Si el mes actual ya se preparó, agrega también la copia de este mes.
    if (await database.initializedMonths.get(currentMonth)) {
      await database.expenses.add({
        month: currentMonth,
        date: dateInMonth(currentMonth, input.day),
        concept: input.concept,
        amountCents: input.amountCents,
        category: input.category,
        kind: 'fijo',
        recurringId: id,
        createdAt: Date.now(),
      })
    }
    return id
  }))
}

/** Cambia la plantilla (meses futuros) y, si se pide, la copia del mes actual. */
export async function updateRecurring(
  database: FinanzasDB,
  id: number,
  input: Omit<RecurringExpense, 'id' | 'active'>,
  currentMonth: string,
  applyToCurrentMonth: boolean,
): Promise<void> {
  await database.transaction('rw', database.recurring, database.expenses, async () => {
    await database.recurring.update(id, { ...input })
    if (applyToCurrentMonth) {
      const instances = await database.expenses.where('recurringId').equals(id).filter((e) => e.month === currentMonth).toArray()
      for (const e of instances) {
        await database.expenses.update(e.id!, {
          concept: input.concept,
          amountCents: input.amountCents,
          category: input.category,
          date: dateInMonth(currentMonth, input.day),
        })
      }
    }
  })
}

/** Deja de repetir un gasto fijo. Los meses anteriores se conservan. */
export async function stopRecurring(database: FinanzasDB, id: number): Promise<void> {
  await database.recurring.update(id, { active: false })
}

/** Vuelve a repetir un gasto fijo pausado (desde el próximo mes que se prepare). */
export async function resumeRecurring(database: FinanzasDB, id: number): Promise<void> {
  await database.recurring.update(id, { active: true })
}

// ---------- Ingresos ----------

export async function updateIncome(database: FinanzasDB, income: IncomeTemplate, month: string): Promise<void> {
  await database.transaction('rw', database.settings, database.monthIncomes, async () => {
    const copy = { grossCents: income.grossCents, deductions: income.deductions.map((d) => ({ ...d })) }
    await database.settings.update('app', { income: copy })
    await database.monthIncomes.put({ month, ...copy })
  })
}

export async function addExtraIncome(database: FinanzasDB, input: { concept: string; amountCents: number; date: string }): Promise<number> {
  return must(await database.extraIncomes.add({ ...input, month: monthOfISO(input.date) }))
}

export async function deleteExtraIncome(database: FinanzasDB, id: number): Promise<void> {
  await database.extraIncomes.delete(id)
}

// ---------- Deudas ----------

export interface DebtInputForm {
  creditor: string
  balanceCents: number
  minPaymentCents: number
  annualRatePct: number
}

export async function addDebt(database: FinanzasDB, input: DebtInputForm): Promise<number> {
  return must(await database.debts.add({ ...input, originalBalanceCents: input.balanceCents, createdAt: new Date().toISOString() }))
}

export async function updateDebt(database: FinanzasDB, id: number, input: DebtInputForm): Promise<void> {
  const d = await database.debts.get(id)
  if (!d) throw new UserError('Esa deuda ya no existe.')
  await database.debts.update(id, {
    ...input,
    originalBalanceCents: Math.max(d.originalBalanceCents, input.balanceCents),
  })
}

/** Borra la deuda y su registro de pagos. Los gastos ya hechos se quedan en tu historial. */
export async function deleteDebt(database: FinanzasDB, id: number): Promise<void> {
  await database.transaction('rw', database.debts, database.debtPayments, database.expenses, async () => {
    const payments = await database.debtPayments.where('debtId').equals(id).toArray()
    for (const p of payments) {
      if (p.expenseId !== undefined) await database.expenses.update(p.expenseId, { debtPaymentId: undefined })
    }
    await database.debtPayments.where('debtId').equals(id).delete()
    await database.debts.delete(id)
  })
}

/**
 * Registra un pago: baja el saldo de la deuda y crea el gasto
 * en "Deudas y ahorro" para que cuente en tu presupuesto del mes.
 */
export async function addDebtPayment(
  database: FinanzasDB,
  debtId: number,
  amountCents: number,
  date: string,
): Promise<number> {
  return must(await database.transaction('rw', database.debts, database.debtPayments, database.expenses, async () => {
    const debt: Debt | undefined = await database.debts.get(debtId)
    if (!debt) throw new UserError('Esa deuda ya no existe.')
    if (debt.balanceCents <= 0) throw new UserError('Esta deuda ya está pagada.')
    const { newBalanceCents } = applyPayment(debt.balanceCents, amountCents)
    const appliedCents = debt.balanceCents - newBalanceCents
    const paymentId = await database.debtPayments.add({ debtId, date, amountCents, appliedCents })
    const expenseId = await database.expenses.add({
      month: monthOfISO(date),
      date,
      concept: `Pago ${debt.creditor}`,
      amountCents,
      category: 'deuda_ahorro',
      kind: 'variable',
      debtPaymentId: paymentId,
      createdAt: Date.now(),
    })
    await database.debtPayments.update(paymentId, { expenseId })
    await database.debts.update(debtId, { balanceCents: newBalanceCents })
    return paymentId
  }))
}

/** Borra un pago: devuelve el saldo a la deuda y quita el gasto. */
export async function deleteDebtPayment(database: FinanzasDB, paymentId: number): Promise<void> {
  await database.transaction('rw', database.debts, database.debtPayments, database.expenses, async () => {
    const p = await database.debtPayments.get(paymentId)
    if (!p) return
    const debt = await database.debts.get(p.debtId)
    if (debt) await database.debts.update(p.debtId, { balanceCents: debt.balanceCents + p.appliedCents })
    if (p.expenseId !== undefined) await database.expenses.delete(p.expenseId)
    await database.debtPayments.delete(paymentId)
  })
}

// ---------- Fondo de emergencia ----------

/**
 * Aporte (monto positivo) o retiro (negativo) del fondo de emergencia.
 * Los aportes se registran como gasto en "Deudas y ahorro".
 */
export async function addFundMovement(database: FinanzasDB, amountCents: number, date: string): Promise<number> {
  return must(await database.transaction('rw', database.settings, database.fundMovements, database.expenses, async () => {
    const s = await getSettings(database)
    if (amountCents === 0) throw new UserError('El monto debe ser mayor a $0.')
    if (amountCents < 0 && -amountCents > s.emergencySavedCents) {
      throw new UserError('No puedes retirar más de lo que tienes ahorrado.')
    }
    const id = await database.fundMovements.add({ date, amountCents })
    if (amountCents > 0) {
      const expenseId = await database.expenses.add({
        month: monthOfISO(date),
        date,
        concept: 'Aporte fondo de emergencia',
        amountCents,
        category: 'deuda_ahorro',
        kind: 'variable',
        fundMovementId: id,
        createdAt: Date.now(),
      })
      await database.fundMovements.update(id, { expenseId })
    }
    await database.settings.update('app', { emergencySavedCents: s.emergencySavedCents + amountCents })
    return id
  }))
}

export async function deleteFundMovement(database: FinanzasDB, id: number): Promise<void> {
  await database.transaction('rw', database.settings, database.fundMovements, database.expenses, async () => {
    const m = await database.fundMovements.get(id)
    if (!m) return
    const s = await getSettings(database)
    await database.settings.update('app', { emergencySavedCents: Math.max(0, s.emergencySavedCents - m.amountCents) })
    if (m.expenseId !== undefined) await database.expenses.delete(m.expenseId)
    await database.fundMovements.delete(id)
  })
}

export type { Expense }

// ---------- Compras diferidas ----------

export type InstallmentInput = Omit<Installment, 'id' | 'trackFrom' | 'createdAt'>

/**
 * Registra una compra diferida. Las cuotas se registran solas como gasto fijo
 * desde el mes actual (las de meses pasados no se inventan: ya las pagaste o ya las anotaste).
 */
export async function addInstallment(database: FinanzasDB, input: InstallmentInput, currentMonth: string): Promise<number> {
  if (input.totalCents <= 0) throw new UserError('El valor de la compra debe ser mayor a $0.')
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > 72) throw new UserError('Las cuotas deben ser entre 1 y 72.')
  if (input.ratePct < 0 || input.ratePct > 60) throw new UserError('El interés debe estar entre 0 % y 60 %.')
  const trackFrom = compareMonths(input.firstMonth, currentMonth) > 0 ? input.firstMonth : currentMonth
  return must(await database.transaction('rw', [database.installments, database.expenses, database.initializedMonths], async () => {
    const id = must(await database.installments.add({ ...input, trackFrom, createdAt: Date.now() }))
    // Si el mes actual ya se preparó, agrega su cuota de una vez.
    const c = cuotaForMonth(input, currentMonth)
    if (c && compareMonths(currentMonth, trackFrom) >= 0 && (await database.initializedMonths.get(currentMonth))) {
      await database.expenses.add({
        month: currentMonth,
        date: dateInMonth(currentMonth, input.day),
        concept: cuotaConcept(input.concept, c.index, input.months),
        amountCents: c.cents,
        category: input.category,
        kind: 'fijo',
        installmentId: id,
        createdAt: Date.now(),
      })
    }
    return id
  }))
}

/**
 * Borra una compra diferida (por error o porque la terminaste de pagar antes).
 * Las cuotas ya registradas hasta hoy se quedan en tu historial; las que tienen fecha después de hoy se quitan.
 */
export async function deleteInstallment(database: FinanzasDB, id: number, today: string): Promise<void> {
  await database.transaction('rw', database.installments, database.expenses, async () => {
    await database.expenses
      .where('installmentId')
      .equals(id)
      .modify((e, ref) => {
        if (e.date > today) {
          delete (ref as { value?: Expense }).value
        } else {
          delete e.installmentId
        }
      })
    await database.installments.delete(id)
  })
}

// ---------- Metas de ahorro ----------

export interface GoalInput {
  name: string
  targetCents: number
  deadline?: string
}

export async function addGoal(database: FinanzasDB, input: GoalInput): Promise<number> {
  if (input.targetCents <= 0) throw new UserError('La meta debe ser mayor a $0.')
  return must(await database.goals.add({ ...input, savedCents: 0, createdAt: Date.now() }))
}

export async function updateGoal(database: FinanzasDB, id: number, input: GoalInput): Promise<void> {
  if (input.targetCents <= 0) throw new UserError('La meta debe ser mayor a $0.')
  const n = await database.goals.update(id, { name: input.name, targetCents: input.targetCents, deadline: input.deadline })
  if (!n && !(await database.goals.get(id))) throw new UserError('Esa meta ya no existe.')
}

/** Borra la meta. Los aportes ya hechos se quedan en el historial de gastos, pero sin enlace a la meta. */
export async function deleteGoal(database: FinanzasDB, id: number): Promise<void> {
  await database.transaction('rw', database.goals, database.expenses, async () => {
    await database.expenses.where('goalId').equals(id).modify((e) => {
      delete e.goalId
    })
    await database.goals.delete(id)
  })
}

/**
 * Aporte (positivo) o retiro (negativo) de una meta.
 * Los aportes se registran como gasto en "Deudas y ahorro"; los retiros solo bajan lo ahorrado.
 */
export async function moveGoalMoney(database: FinanzasDB, goalId: number, amountCents: number, date: string): Promise<void> {
  await database.transaction('rw', database.goals, database.expenses, async () => {
    const g: Goal | undefined = await database.goals.get(goalId)
    if (!g) throw new UserError('Esa meta ya no existe.')
    if (amountCents === 0) throw new UserError('El monto debe ser mayor a $0.')
    if (amountCents < 0 && -amountCents > g.savedCents) throw new UserError('No puedes retirar más de lo que tienes ahorrado en esta meta.')
    if (amountCents > 0) {
      await database.expenses.add({
        month: monthOfISO(date),
        date,
        concept: `Ahorro: ${g.name}`.slice(0, 60),
        amountCents,
        category: 'deuda_ahorro',
        kind: 'variable',
        goalId,
        createdAt: Date.now(),
      })
    }
    await database.goals.update(goalId, { savedCents: g.savedCents + amountCents })
  })
}

// ---------- Cuestionario de bienvenida ----------

export interface OnboardingInput {
  profile: Omit<Profile, 'completedAt'>
  income: IncomeTemplate
  /** Gastos fijos nuevos (los que ya existían se conservan). */
  recurring: Omit<RecurringExpense, 'id' | 'active'>[]
  /** Deudas nuevas (las que ya existían se conservan). */
  debts: DebtInputForm[]
  emergencySavedCents: number
  /** Ajustes sugeridos por el asesor (meses de fondo, aporte mensual, extra a deudas). */
  settingsPatch?: Partial<Pick<Settings, 'emergencyMonths' | 'emergencyMonthlyCents' | 'debtExtraCents'>>
}

/** Guarda todo lo respondido en el cuestionario de una sola vez. */
export async function completeOnboarding(database: FinanzasDB, input: OnboardingInput, currentMonth: string, now: Date = new Date()): Promise<void> {
  await database.transaction(
    'rw',
    [database.settings, database.monthIncomes, database.recurring, database.expenses, database.initializedMonths, database.debts],
    async () => {
      await getSettings(database)
      const income = { grossCents: input.income.grossCents, deductions: input.income.deductions.map((d) => ({ ...d })) }
      await database.settings.update('app', {
        income,
        emergencySavedCents: input.emergencySavedCents,
        ...input.settingsPatch,
        profile: { ...input.profile, completedAt: now.toISOString() },
      })
      await database.monthIncomes.put({ month: currentMonth, ...income })
      const monthReady = !!(await database.initializedMonths.get(currentMonth))
      for (const r of input.recurring) {
        const id = must(await database.recurring.add({ ...r, active: true }))
        if (monthReady) {
          await database.expenses.add({
            month: currentMonth,
            date: dateInMonth(currentMonth, r.day),
            concept: r.concept,
            amountCents: r.amountCents,
            category: r.category,
            kind: 'fijo',
            recurringId: id,
            createdAt: now.getTime(),
          })
        }
      }
      for (const d of input.debts) {
        await database.debts.add({ ...d, originalBalanceCents: d.balanceCents, createdAt: now.toISOString() })
      }
    },
  )
}

// ---------- Importar desde Gmail ----------

export type GmailImportItem =
  | { sourceId: string; action: 'skip' }
  | { sourceId: string; action: 'expense'; expense: Omit<ExpenseInput, 'kind' | 'sourceId'> }
  | { sourceId: string; action: 'income'; income: { concept: string; amountCents: number; date: string; detail?: MovementDetail } }
  | { sourceId: string; action: 'salary'; month: string; netCents: number }
  | { sourceId: string; action: 'savings'; concept: string; amountCents: number; day: number }
  /** Compra con tarjeta que se difirió: se registra como compra diferida (sus cuotas son los gastos), no como un gasto. */
  | { sourceId: string; action: 'installment'; installment: InstallmentInput; currentMonth: string }

/**
 * Guarda lo elegido al revisar los correos. Cada correo queda marcado como
 * revisado (aunque se omita) para no proponerlo otra vez.
 * Sueldo: deja el neto del mes igual a lo que llegó, sin tocar los descuentos.
 */
export async function saveGmailImport(database: FinanzasDB, items: GmailImportItem[]): Promise<number> {
  return database.transaction(
    'rw',
    [
      database.importedEmails,
      database.expenses,
      database.extraIncomes,
      database.monthIncomes,
      database.settings,
      database.recurring,
      database.installments,
      database.initializedMonths,
    ],
    async () => {
      let saved = 0
      for (const it of items) {
        if (await database.importedEmails.get(it.sourceId)) continue
        if (it.action === 'expense') {
          await database.expenses.add({
            ...it.expense,
            kind: 'variable',
            month: monthOfISO(it.expense.date),
            sourceId: it.sourceId,
            createdAt: Date.now(),
          })
          saved++
        } else if (it.action === 'income') {
          await database.extraIncomes.add({ ...it.income, month: monthOfISO(it.income.date), sourceId: it.sourceId })
          saved++
        } else if (it.action === 'salary') {
          const current = await database.monthIncomes.get(it.month)
          const deductions = current?.deductions ?? (await getSettings(database)).income.deductions
          const deductionsCents = deductions.reduce((a, d) => a + d.amountCents, 0)
          await database.monthIncomes.put({
            month: it.month,
            grossCents: it.netCents + deductionsCents,
            deductions: deductions.map((d) => ({ ...d })),
          })
          saved++
        } else if (it.action === 'savings') {
          // Ahorro programado: un gasto fijo en "Deudas y ahorro". Si ya existe, se actualiza (rige desde el próximo mes).
          const existing = (await database.recurring.toArray()).find((r) => r.concept.toLowerCase() === it.concept.toLowerCase())
          const data = { concept: it.concept, amountCents: it.amountCents, day: it.day, category: 'deuda_ahorro' as const, active: true }
          if (existing) await database.recurring.update(existing.id!, data)
          else await database.recurring.add(data)
          saved++
        } else if (it.action === 'installment') {
          await addInstallment(database, it.installment, it.currentMonth)
          saved++
        }
        await database.importedEmails.put({ id: it.sourceId, at: Date.now() })
      }
      return saved
    },
  )
}
