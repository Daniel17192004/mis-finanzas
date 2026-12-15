import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FinanzasDB, type RecurringExpense } from './schema'
import { seedIfEmpty } from './seed'
import { ensureMonth, ensureMonthsUpToNow } from './recurring'
import {
  addDebt,
  addDebtPayment,
  addExpense,
  addFundMovement,
  addRecurring,
  completeOnboarding,
  deleteDebt,
  deleteExpense,
  stopRecurring,
  updateExpense,
  updateIncome,
  updateRecurring,
  saveGmailImport,
  addGoal,
  updateGoal,
  deleteGoal,
  moveGoalMoney,
  addInstallment,
  deleteInstallment,
} from './actions'
import { exportBackup, exportExpensesCsv, importBackup, validateBackup } from './backup'
import { saveInvoices, setInvoiceCategory } from './invoices'

const DEC = new Date(2026, 11, 14) // 14 de diciembre de 2026
const FEB = new Date(2027, 1, 3)
let db: FinanzasDB
let n = 0

/** Datos de ejemplo para las pruebas (sueldo con IESS y 7 gastos fijos). */
const FIXTURE_RECURRING: Omit<RecurringExpense, 'id'>[] = [
  { concept: 'Plan celular', amountCents: 2800, category: 'necesidad', day: 1, active: true },
  { concept: 'Internet', amountCents: 2000, category: 'necesidad', day: 1, active: true },
  { concept: 'Luz', amountCents: 3000, category: 'necesidad', day: 1, active: true },
  { concept: 'Seguro', amountCents: 800, category: 'necesidad', day: 1, active: true },
  { concept: 'Gasolina', amountCents: 3000, category: 'necesidad', day: 1, active: true },
  { concept: 'Aporte familiar', amountCents: 3000, category: 'necesidad', day: 1, active: true },
  { concept: 'Streaming', amountCents: 1000, category: 'gusto', day: 1, active: true },
]

async function seedFixture(database: FinanzasDB, now: Date) {
  await seedIfEmpty(database, now)
  await database.settings.update('app', { income: { grossCents: 84300, deductions: [{ label: 'IESS', amountCents: 7560 }] } })
  await database.recurring.bulkAdd(FIXTURE_RECURRING.map((r) => ({ ...r })))
}

beforeEach(async () => {
  db = new FinanzasDB(`test-${n++}`)
  await seedFixture(db, DEC)
})
afterEach(async () => {
  db.close()
  await db.delete()
})

describe('datos iniciales', () => {
  it('una cuenta nueva empieza vacía y sin perfil', async () => {
    const fresh = new FinanzasDB(`test-fresh-${n++}`)
    expect(await seedIfEmpty(fresh, DEC)).toBe(true)
    const s = (await fresh.settings.get('app'))!
    expect(s.income).toEqual({ grossCents: 0, deductions: [] })
    expect(s.firstMonth).toBe('2026-12')
    expect(s.profile).toBeUndefined()
    expect(await fresh.recurring.count()).toBe(0)
    expect(await fresh.debts.count()).toBe(0)
    fresh.close()
    await fresh.delete()
  })
  it('no vuelve a cargar si ya existen datos', async () => {
    expect(await seedIfEmpty(db, DEC)).toBe(false)
    expect(await db.recurring.count()).toBe(7)
  })
})

describe('cuestionario de bienvenida', () => {
  it('guarda ingreso, gastos fijos, deudas y perfil, y los aplica al mes actual', async () => {
    await ensureMonth(db, '2026-12', DEC)
    await completeOnboarding(
      db,
      {
        profile: { name: 'Ana', dependents: 1, incomeType: 'fijo', goal: 'ahorro' },
        income: { grossCents: 100000, deductions: [{ label: 'IESS', amountCents: 9450 }] },
        recurring: [{ concept: 'Arriendo', amountCents: 25000, category: 'necesidad', day: 5 }],
        debts: [{ creditor: 'Tarjeta', balanceCents: 30000, minPaymentCents: 3000, annualRatePct: 16 }],
        emergencySavedCents: 12000,
        settingsPatch: { emergencyMonths: 6, debtExtraCents: 2000 },
      },
      '2026-12',
      DEC,
    )
    const s = (await db.settings.get('app'))!
    expect(s.profile).toMatchObject({ name: 'Ana', dependents: 1, goal: 'ahorro' })
    expect(s.profile!.completedAt).toBe(DEC.toISOString())
    expect(s.income.grossCents).toBe(100000)
    expect(s.emergencySavedCents).toBe(12000)
    expect(s.emergencyMonths).toBe(6)
    expect(s.debtExtraCents).toBe(2000)
    expect((await db.monthIncomes.get('2026-12'))!.grossCents).toBe(100000)
    expect(await db.recurring.count()).toBe(8)
    const arriendo = (await db.expenses.where('month').equals('2026-12').toArray()).find((e) => e.concept === 'Arriendo')!
    expect(arriendo).toMatchObject({ date: '2026-12-05', kind: 'fijo', amountCents: 25000 })
    const debts = await db.debts.toArray()
    expect(debts).toHaveLength(1)
    expect(debts[0].originalBalanceCents).toBe(30000)
  })
})

describe('gastos fijos que se repiten cada mes', () => {
  it('genera los gastos del mes una sola vez', async () => {
    await ensureMonth(db, '2026-12', DEC)
    await ensureMonth(db, '2026-12', DEC)
    const exp = await db.expenses.where('month').equals('2026-12').toArray()
    expect(exp).toHaveLength(7)
    expect(exp.every((e) => e.kind === 'fijo' && e.date === '2026-12-01')).toBe(true)
    expect((await db.monthIncomes.get('2026-12'))!.grossCents).toBe(84300)
  })
  it('un gasto fijo borrado no reaparece en ese mes', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const first = (await db.expenses.toArray())[0]
    await deleteExpense(db, first.id!)
    await ensureMonth(db, '2026-12', DEC)
    expect(await db.expenses.count()).toBe(6)
  })
  it('rellena meses que no abriste y no genera meses futuros ni anteriores', async () => {
    await ensureMonthsUpToNow(db, FEB)
    expect((await db.initializedMonths.toArray()).map((m) => m.month)).toEqual(['2026-12', '2027-01', '2027-02'])
    await ensureMonth(db, '2027-03', FEB)
    await ensureMonth(db, '2026-11', FEB)
    expect(await db.expenses.where('month').anyOf('2027-03', '2026-11').count()).toBe(0)
  })
  it('un gasto nuevo marcado como fijo se repite el mes siguiente', async () => {
    await ensureMonth(db, '2026-12', DEC)
    await addExpense(db, { concept: 'Gimnasio', amountCents: 2500, category: 'gusto', date: '2026-12-10', kind: 'fijo' })
    await ensureMonth(db, '2027-01', new Date(2027, 0, 2))
    const jan = await db.expenses.where('month').equals('2027-01').toArray()
    expect(jan.find((e) => e.concept === 'Gimnasio')).toMatchObject({ date: '2027-01-10', amountCents: 2500 })
  })
  it('editar la plantilla cambia el mes actual (si se pide) y los siguientes; pausarla los detiene', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const luz = (await db.recurring.toArray()).find((r) => r.concept === 'Luz')!
    await updateRecurring(db, luz.id!, { concept: 'Luz', amountCents: 3500, category: 'necesidad', day: 5 }, '2026-12', true)
    const dec = (await db.expenses.where('recurringId').equals(luz.id!).toArray())[0]
    expect(dec).toMatchObject({ amountCents: 3500, date: '2026-12-05' })
    await stopRecurring(db, luz.id!)
    await ensureMonth(db, '2027-01', new Date(2027, 0, 2))
    expect(await db.expenses.where('month').equals('2027-01').count()).toBe(6)
  })
  it('una plantilla nueva aparece en el mes actual ya preparado', async () => {
    await ensureMonth(db, '2026-12', DEC)
    await addRecurring(db, { concept: 'Agua', amountCents: 1200, category: 'necesidad', day: 31 }, '2026-12')
    expect((await db.expenses.where('month').equals('2026-12').toArray()).find((e) => e.concept === 'Agua')!.date).toBe('2026-12-31')
  })
  it('cambiar el sueldo no cambia los meses anteriores', async () => {
    await ensureMonthsUpToNow(db, new Date(2027, 0, 5))
    await updateIncome(db, { grossCents: 90000, deductions: [{ label: 'IESS', amountCents: 8505 }] }, '2027-01')
    expect((await db.monthIncomes.get('2026-12'))!.grossCents).toBe(84300)
    expect((await db.monthIncomes.get('2027-01'))!.grossCents).toBe(90000)
  })
})

describe('pagos de deuda', () => {
  it('un pago baja el saldo y aparece como gasto; borrarlo lo revierte', async () => {
    const id = await addDebt(db, { creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 2500, annualRatePct: 16 })
    await addDebtPayment(db, id, 12000, '2026-12-14')
    expect((await db.debts.get(id))!.balanceCents).toBe(38000)
    const exp = (await db.expenses.toArray()).find((e) => e.debtPaymentId !== undefined)!
    expect(exp).toMatchObject({ concept: 'Pago Tarjeta', category: 'deuda_ahorro', amountCents: 12000, month: '2026-12' })
    await deleteExpense(db, exp.id!)
    expect((await db.debts.get(id))!.balanceCents).toBe(50000)
    expect(await db.debtPayments.count()).toBe(0)
  })
  it('no deja editar el monto de un pago desde Gastos', async () => {
    const id = await addDebt(db, { creditor: 'X', balanceCents: 1000, minPaymentCents: 100, annualRatePct: 0 })
    await addDebtPayment(db, id, 500, '2026-12-14')
    const exp = (await db.expenses.toArray())[0]
    await expect(
      updateExpense(db, exp.id!, { concept: 'x', amountCents: 1, category: 'gusto', date: '2026-12-14', kind: 'variable' }),
    ).rejects.toThrow(/Edítalo desde su sección/)
  })
  it('pagar de más deja el saldo en 0 y al revertir vuelve al saldo original', async () => {
    const id = await addDebt(db, { creditor: 'X', balanceCents: 1000, minPaymentCents: 100, annualRatePct: 0 })
    const pid = await addDebtPayment(db, id, 1500, '2026-12-14')
    expect((await db.debts.get(id))!.balanceCents).toBe(0)
    await expect(addDebtPayment(db, id, 100, '2026-12-14')).rejects.toThrow(/ya está pagada/)
    const p = (await db.debtPayments.get(pid))!
    await deleteExpense(db, p.expenseId!)
    expect((await db.debts.get(id))!.balanceCents).toBe(1000)
  })
  it('borrar una deuda conserva los gastos ya hechos', async () => {
    const id = await addDebt(db, { creditor: 'X', balanceCents: 1000, minPaymentCents: 100, annualRatePct: 0 })
    await addDebtPayment(db, id, 500, '2026-12-14')
    await deleteDebt(db, id)
    const exp = await db.expenses.toArray()
    expect(exp).toHaveLength(1)
    expect(exp[0].debtPaymentId).toBeUndefined()
  })
})

describe('fondo de emergencia', () => {
  it('aporte suma al fondo y cuenta como gasto; retiro resta sin gasto', async () => {
    await addFundMovement(db, 5000, '2026-12-14')
    await addFundMovement(db, -2000, '2026-12-15')
    expect((await db.settings.get('app'))!.emergencySavedCents).toBe(3000)
    expect(await db.expenses.count()).toBe(1)
    await expect(addFundMovement(db, -9000, '2026-12-15')).rejects.toThrow(/No puedes retirar/)
  })
  it('borrar el gasto del aporte lo quita del fondo', async () => {
    await addFundMovement(db, 5000, '2026-12-14')
    const e = (await db.expenses.toArray())[0]
    await deleteExpense(db, e.id!)
    expect((await db.settings.get('app'))!.emergencySavedCents).toBe(0)
  })
})

describe('metas de ahorro', () => {
  it('aportar suma a la meta y cuenta como gasto; retirar resta sin gasto', async () => {
    const id = await addGoal(db, { name: 'Viaje', targetCents: 100000, deadline: '2027-06' })
    await moveGoalMoney(db, id, 20000, '2026-12-14')
    await moveGoalMoney(db, id, -5000, '2026-12-15')
    expect((await db.goals.get(id))!.savedCents).toBe(15000)
    const exp = await db.expenses.where('goalId').equals(id).toArray()
    expect(exp).toHaveLength(1)
    expect(exp[0]).toMatchObject({ concept: 'Ahorro: Viaje', category: 'deuda_ahorro', amountCents: 20000, month: '2026-12' })
    await expect(moveGoalMoney(db, id, -99999, '2026-12-15')).rejects.toThrow(/No puedes retirar/)
    await expect(moveGoalMoney(db, id, 0, '2026-12-15')).rejects.toThrow(/mayor a \$0/)
  })
  it('borrar el gasto del aporte lo quita de la meta y no deja editarlo desde Gastos', async () => {
    const id = await addGoal(db, { name: 'Carro', targetCents: 500000 })
    await moveGoalMoney(db, id, 3000, '2026-12-14')
    const e = (await db.expenses.where('goalId').equals(id).toArray())[0]
    await expect(updateExpense(db, e.id!, { concept: 'x', amountCents: 1, category: 'gusto', date: '2026-12-14', kind: 'variable' })).rejects.toThrow(
      /aporte de ahorro/,
    )
    await deleteExpense(db, e.id!)
    expect((await db.goals.get(id))!.savedCents).toBe(0)
    expect(await db.expenses.where('goalId').equals(id).count()).toBe(0)
  })
  it('editar y borrar la meta conserva los gastos ya hechos', async () => {
    const id = await addGoal(db, { name: 'Laptop', targetCents: 80000 })
    await updateGoal(db, id, { name: 'Laptop nueva', targetCents: 90000, deadline: '2027-03' })
    expect(await db.goals.get(id)).toMatchObject({ name: 'Laptop nueva', targetCents: 90000, deadline: '2027-03', savedCents: 0 })
    await moveGoalMoney(db, id, 1000, '2026-12-14')
    await deleteGoal(db, id)
    expect(await db.goals.count()).toBe(0)
    const left = await db.expenses.filter((x) => x.concept === 'Ahorro: Laptop nueva').toArray()
    expect(left).toHaveLength(1)
    expect(left[0].goalId).toBeUndefined()
    await expect(addGoal(db, { name: 'X', targetCents: 0 })).rejects.toThrow()
  })
  it('las metas viajan en el respaldo', async () => {
    const id = await addGoal(db, { name: 'Viaje', targetCents: 100000 })
    await moveGoalMoney(db, id, 2500, '2026-12-14')
    const json = JSON.parse(JSON.stringify(await exportBackup(db)))
    const other = new FinanzasDB(`test-goals-${n++}`)
    await seedFixture(other, DEC)
    await importBackup(other, json)
    expect((await other.goals.toArray())[0]).toMatchObject({ name: 'Viaje', savedCents: 2500 })
    other.close()
    await other.delete()
  })
})

describe('compras diferidas', () => {
  const tv = { concept: 'Televisor', card: 'Visa', category: 'gusto' as const, totalCents: 60000, months: 6, ratePct: 0, day: 15 }

  it('registra la cuota de este mes y las siguientes se generan solas cada mes', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addInstallment(db, { ...tv, firstMonth: '2026-12' }, '2026-12')
    let cuotas = await db.expenses.where('installmentId').equals(id).toArray()
    expect(cuotas).toHaveLength(1)
    expect(cuotas[0]).toMatchObject({ month: '2026-12', date: '2026-12-15', concept: 'Televisor (cuota 1/6)', amountCents: 10000, kind: 'fijo', category: 'gusto' })
    await ensureMonthsUpToNow(db, FEB)
    cuotas = await db.expenses.where('installmentId').equals(id).sortBy('month')
    expect(cuotas.map((c) => c.concept)).toEqual(['Televisor (cuota 1/6)', 'Televisor (cuota 2/6)', 'Televisor (cuota 3/6)'])
    expect(cuotas.map((c) => c.month)).toEqual(['2026-12', '2027-01', '2027-02'])
  })
  it('un diferido que empezó antes no inventa cuotas de meses pasados', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addInstallment(db, { ...tv, firstMonth: '2026-09' }, '2026-12')
    expect((await db.installments.get(id))!.trackFrom).toBe('2026-12')
    const cuotas = await db.expenses.where('installmentId').equals(id).toArray()
    expect(cuotas.map((c) => c.concept)).toEqual(['Televisor (cuota 4/6)'])
    // Termina en febrero: marzo ya no tiene cuota.
    await ensureMonthsUpToNow(db, new Date(2027, 2, 5))
    expect(await db.expenses.where('installmentId').equals(id).count()).toBe(3)
  })
  it('un diferido que empieza el próximo mes no crea cuota este mes', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addInstallment(db, { ...tv, firstMonth: '2027-01' }, '2026-12')
    expect(await db.expenses.where('installmentId').equals(id).count()).toBe(0)
    await ensureMonthsUpToNow(db, FEB)
    expect(await db.expenses.where('installmentId').equals(id).count()).toBe(2)
  })
  it('con intereses la cuota sube y no se puede editar desde Gastos', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addInstallment(db, { ...tv, totalCents: 100000, months: 12, ratePct: 16, firstMonth: '2026-12' }, '2026-12')
    const c = (await db.expenses.where('installmentId').equals(id).toArray())[0]
    expect(c.amountCents).toBe(9073)
    await expect(updateExpense(db, c.id!, { concept: 'x', amountCents: 1, category: 'gusto', date: '2026-12-15', kind: 'variable' })).rejects.toThrow(/compra diferida/)
    // Borrar la cuota de un mes no borra el diferido.
    await deleteExpense(db, c.id!)
    expect(await db.installments.count()).toBe(1)
  })
  it('borrar el diferido quita las cuotas futuras y deja las ya pasadas', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addInstallment(db, { ...tv, day: 28, firstMonth: '2026-11' }, '2026-12')
    await ensureMonthsUpToNow(db, FEB)
    expect(await db.expenses.where('installmentId').equals(id).count()).toBe(3)
    // Hoy es 2027-01-30: la cuota del 28 de enero ya pasó; la del 28 de febrero no.
    await deleteInstallment(db, id, '2027-01-30')
    expect(await db.installments.count()).toBe(0)
    const left = await db.expenses.filter((e) => e.concept.startsWith('Televisor')).sortBy('date')
    expect(left.map((e) => e.date)).toEqual(['2026-12-28', '2027-01-28'])
    expect(left.every((e) => e.installmentId === undefined)).toBe(true)
  })
  it('valida los datos y viaja en el respaldo', async () => {
    await expect(addInstallment(db, { ...tv, totalCents: 0, firstMonth: '2026-12' }, '2026-12')).rejects.toThrow()
    await expect(addInstallment(db, { ...tv, months: 0, firstMonth: '2026-12' }, '2026-12')).rejects.toThrow()
    await expect(addInstallment(db, { ...tv, ratePct: -1, firstMonth: '2026-12' }, '2026-12')).rejects.toThrow()
    await addInstallment(db, { ...tv, firstMonth: '2026-12' }, '2026-12')
    const json = JSON.parse(JSON.stringify(await exportBackup(db)))
    const other = new FinanzasDB(`test-inst-${n++}`)
    await seedFixture(other, DEC)
    await importBackup(other, json)
    expect((await other.installments.toArray())[0]).toMatchObject({ concept: 'Televisor', months: 6, trackFrom: '2026-12' })
    other.close()
    await other.delete()
  })
})

describe('respaldo', () => {
  it('exporta e importa todo sin perder datos', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addDebt(db, { creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 2500, annualRatePct: 16 })
    await addDebtPayment(db, id, 1000, '2026-12-14')
    const json = JSON.parse(JSON.stringify(await exportBackup(db)))
    expect(validateBackup(json)).toBeNull()

    const other = new FinanzasDB(`test-import-${n++}`)
    await seedFixture(other, FEB)
    await importBackup(other, json)
    expect(await other.expenses.count()).toBe(8)
    expect((await other.debts.toArray())[0].balanceCents).toBe(49000)
    expect((await other.settings.get('app'))!.firstMonth).toBe('2026-12')
    other.close()
    await other.delete()
  })
  it('rechaza archivos que no son respaldos', async () => {
    expect(validateBackup({ hola: 1 })).toBe('Este archivo no es un respaldo de Olivo.')
    expect(validateBackup('texto')).toBe('El archivo no es un respaldo válido.')
    expect(validateBackup({ app: 'mis-finanzas', version: 99, data: {} })).toMatch(/versión más nueva/)
    expect(validateBackup({ app: 'mis-finanzas', version: 1, data: { settings: [] } })).toMatch(/configuración/)
    expect(validateBackup({ app: 'mis-finanzas', version: 1, data: { settings: [{ id: 'app' }], expenses: [{ amountCents: 1.5 }] } })).toMatch(/montos inválidos/)
    await expect(importBackup(db, { hola: 1 })).rejects.toThrow()
    expect(await db.recurring.count()).toBe(7)
  })
  it('exporta CSV para Excel', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const csv = await exportExpensesCsv(db)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lines = csv.slice(1).trimEnd().split('\r\n')
    expect(lines[0]).toBe('Fecha;Mes;Concepto;Categoría;Tipo;Monto (USD);Movimiento;Comercio o persona;Lugar;Hora;Banco y cuenta')
    expect(lines).toHaveLength(8)
    expect(lines).toContain('2026-12-01;2026-12;Plan celular;Necesidad;Fijo;28,00;;;;;')
  })
})

describe('importar desde Gmail', () => {
  it('guarda gastos, ingresos y sueldo, y no repite correos', async () => {
    const detail = { type: 'compra' as const, counterparty: 'AIRBNB * X', bank: 'Banco Bolivariano', account: '*061', time: '22:23' }
    const items = [
      { sourceId: 'a', action: 'expense' as const, expense: { concept: 'Airbnb', amountCents: 100, category: 'gusto' as const, date: '2026-11-11', detail } },
      { sourceId: 'b', action: 'income' as const, income: { concept: 'Transferencia de Ana', amountCents: 2550, date: '2026-12-01' } },
      { sourceId: 'c', action: 'salary' as const, month: '2026-11', netCents: 80000 },
      { sourceId: 'd', action: 'skip' as const },
      { sourceId: 'e', action: 'savings' as const, concept: 'Ahorro Cuenta Más', amountCents: 17200, day: 1 },
    ]
    expect(await saveGmailImport(db, items)).toBe(4)
    const plan = (await db.recurring.toArray()).find((r) => r.concept === 'Ahorro Cuenta Más')
    expect(plan).toMatchObject({ amountCents: 17200, day: 1, category: 'deuda_ahorro', active: true })
    // Un cambio posterior del ahorro actualiza el mismo gasto fijo.
    await saveGmailImport(db, [{ sourceId: 'f', action: 'savings', concept: 'Ahorro Cuenta Más', amountCents: 20000, day: 5 }])
    expect((await db.recurring.toArray()).filter((r) => r.concept === 'Ahorro Cuenta Más')).toMatchObject([{ amountCents: 20000, day: 5 }])
    const exp = await db.expenses.where('month').equals('2026-11').filter((e) => e.sourceId === 'a').first()
    expect(exp).toMatchObject({ concept: 'Airbnb', amountCents: 100, kind: 'variable', detail })
    expect(await db.extraIncomes.where('month').equals('2026-12').count()).toBe(1)
    const nov = await db.monthIncomes.get('2026-11')
    expect(nov!.grossCents - nov!.deductions.reduce((a, d) => a + d.amountCents, 0)).toBe(80000)
    expect(await db.importedEmails.count()).toBe(6)
    // Volver a guardar los mismos correos no duplica nada.
    expect(await saveGmailImport(db, items)).toBe(0)
    expect(await db.expenses.filter((e) => e.sourceId === 'a').count()).toBe(1)
  })

  it('una compra diferida desde Gmail se guarda como diferido y no como gasto', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const installment = { concept: 'Celular', card: 'Banco Bolivariano *061', category: 'gusto' as const, totalCents: 90000, months: 12, ratePct: 0, firstMonth: '2026-12', day: 10 }
    expect(await saveGmailImport(db, [{ sourceId: 'g', action: 'installment', installment, currentMonth: '2026-12' }])).toBe(1)
    const list = await db.installments.toArray()
    expect(list).toMatchObject([{ concept: 'Celular', totalCents: 90000, months: 12 }])
    // Solo la cuota del mes es gasto, no los $900.
    const dec = await db.expenses.where('month').equals('2026-12').filter((e) => e.installmentId === list[0].id).toArray()
    expect(dec).toMatchObject([{ amountCents: 7500, concept: 'Celular (cuota 1/12)' }])
    expect(await db.expenses.filter((e) => e.amountCents === 90000).count()).toBe(0)
    expect(await db.importedEmails.get('g')).toBeTruthy()
    // No se repite.
    expect(await saveGmailImport(db, [{ sourceId: 'g', action: 'installment', installment, currentMonth: '2026-12' }])).toBe(0)
    expect(await db.installments.count()).toBe(1)
  })
})

describe('facturas del SRI', () => {
  let d: FinanzasDB
  beforeEach(() => {
    d = new FinanzasDB(`sri-${Math.random()}`)
  })
  afterEach(async () => {
    d.close()
    await d.delete()
  })
  const inv = (id: string, supplier: string, ruc = '1790000000001') => ({
    id,
    number: '001-001-000000001',
    date: '2026-12-05',
    ruc,
    supplier,
    buyerId: '0900000000',
    buyerName: 'CLIENTE DE PRUEBA',
    baseCents: 1000,
    ivaCents: 150,
    totalCents: 1150,
    items: '',
    consumidorFinal: false,
  })

  it('guarda con rubro sugerido, sin duplicar y recordando los correos', async () => {
    const r1 = await saveInvoices(d, [inv('A', 'Farmacia Prueba'), inv('A', 'Farmacia Prueba'), inv('B', 'Comercial XYZ', '1790000000002')], 'gmail', ['m1'])
    expect(r1).toEqual({ added: 2, existing: 1 })
    expect((await d.invoices.get('A'))?.category).toBe('salud')
    expect((await d.invoices.get('B'))?.category).toBe('pendiente')
    expect(await d.importedEmails.get('sri:m1')).toBeDefined()
    await setInvoiceCategory(d, 'A', 'alimentacion')
    const r2 = await saveInvoices(d, [inv('A', 'Farmacia Prueba')], 'archivo')
    expect(r2).toEqual({ added: 0, existing: 1 })
    expect((await d.invoices.get('A'))?.category).toBe('alimentacion')
  })

  it('cambia el rubro de todas las facturas del mismo proveedor', async () => {
    await saveInvoices(d, [inv('A', 'Comercial XYZ'), inv('B', 'Comercial XYZ'), inv('C', 'Otro', '1790000000009')], 'archivo')
    expect(await setInvoiceCategory(d, 'A', 'vestimenta', true)).toBe(2)
    expect((await d.invoices.get('B'))?.category).toBe('vestimenta')
    expect((await d.invoices.get('C'))?.category).toBe('pendiente')
  })

  it('las facturas entran en el respaldo y un respaldo viejo sin facturas se importa', async () => {
    await seedIfEmpty(d)
    await saveInvoices(d, [inv('A', 'Farmacia Prueba')], 'archivo')
    const file = await exportBackup(d)
    expect(file.data.invoices).toHaveLength(1)
    const old = { ...file, data: { ...file.data } } as typeof file
    delete (old.data as Partial<typeof file.data>).invoices
    await importBackup(d, old)
    expect(await d.invoices.count()).toBe(0)
    await importBackup(d, file)
    expect(await d.invoices.count()).toBe(1)
  })
})
