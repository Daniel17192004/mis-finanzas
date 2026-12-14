import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FinanzasDB } from './schema'
import { seedIfEmpty } from './seed'
import { ensureMonth, ensureMonthsUpToNow } from './recurring'
import {
  addDebt,
  addDebtPayment,
  addExpense,
  addFundMovement,
  addRecurring,
  deleteDebt,
  deleteExpense,
  stopRecurring,
  updateExpense,
  updateIncome,
  updateRecurring,
} from './actions'
import { exportBackup, exportExpensesCsv, importBackup, validateBackup } from './backup'

const DEC = new Date(2026, 11, 14) // 14 de diciembre de 2026
const FEB = new Date(2027, 1, 3)
let db: FinanzasDB
let n = 0

beforeEach(async () => {
  db = new FinanzasDB(`test-${n++}`)
  await seedIfEmpty(db, DEC)
})
afterEach(async () => {
  db.close()
  await db.delete()
})

describe('datos iniciales', () => {
  it('carga sueldo, IESS y 7 gastos fijos; deudas vacías', async () => {
    const s = (await db.settings.get('app'))!
    expect(s.income.grossCents).toBe(84300)
    expect(s.income.deductions).toEqual([{ label: 'IESS', amountCents: 7560 }])
    expect(s.firstMonth).toBe('2026-12')
    const rec = await db.recurring.toArray()
    expect(rec).toHaveLength(7)
    expect(rec.reduce((a, r) => a + r.amountCents, 0)).toBe(15600)
    expect(await db.debts.count()).toBe(0)
  })
  it('no vuelve a cargar si ya existen datos', async () => {
    expect(await seedIfEmpty(db, DEC)).toBe(false)
    expect(await db.recurring.count()).toBe(7)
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

describe('respaldo', () => {
  it('exporta e importa todo sin perder datos', async () => {
    await ensureMonth(db, '2026-12', DEC)
    const id = await addDebt(db, { creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 2500, annualRatePct: 16 })
    await addDebtPayment(db, id, 1000, '2026-12-14')
    const json = JSON.parse(JSON.stringify(await exportBackup(db)))
    expect(validateBackup(json)).toBeNull()

    const other = new FinanzasDB(`test-import-${n++}`)
    await seedIfEmpty(other, FEB)
    await importBackup(other, json)
    expect(await other.expenses.count()).toBe(8)
    expect((await other.debts.toArray())[0].balanceCents).toBe(49000)
    expect((await other.settings.get('app'))!.firstMonth).toBe('2026-12')
    other.close()
    await other.delete()
  })
  it('rechaza archivos que no son respaldos', async () => {
    expect(validateBackup({ hola: 1 })).toBe('Este archivo no es un respaldo de Mis Finanzas.')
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
    expect(lines[0]).toBe('Fecha;Mes;Concepto;Categoría;Tipo;Monto (USD)')
    expect(lines).toHaveLength(8)
    expect(lines).toContain('2026-12-01;2026-12;Plan celular;Necesidad;Fijo;28,00')
  })
})
