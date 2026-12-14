import type { FinanzasDB } from '../db/schema'
import { buildAdvisorInput } from '../hooks/advisor'
import { diagnose } from '../lib/advisor'
import { emergencyTargetCents, essentialMonthlyCents } from '../lib/emergency'
import { currentMonthKey, lastNMonths, prevMonth } from '../lib/months'
import type { ExportData } from './excel'

/** Junta todos los datos de la base para el reporte de Excel. */
export async function collectExportData(db: FinanzasDB, now: Date = new Date()): Promise<ExportData> {
  const settings = await db.settings.get('app')
  if (!settings) throw new Error('Todavía no hay datos para exportar.')
  const [monthIncomes, extraIncomes, expenses, recurring, debts, debtPayments, fundMovements] = await Promise.all([
    db.monthIncomes.toArray(),
    db.extraIncomes.toArray(),
    db.expenses.toArray(),
    db.recurring.toArray(),
    db.debts.toArray(),
    db.debtPayments.toArray(),
    db.fundMovements.toArray(),
  ])
  const month = currentMonthKey(now)
  const needsTotals = lastNMonths(prevMonth(month), 3).map((m) =>
    m < settings.firstMonth ? 0 : expenses.filter((e) => e.month === m && e.category === 'necesidad').reduce((a, e) => a + e.amountCents, 0),
  )
  const fixedNeeds = recurring.filter((r) => r.active && r.category === 'necesidad').reduce((a, r) => a + r.amountCents, 0)
  return {
    generatedAt: now,
    name: settings.profile?.name ?? '',
    username: '',
    rule: settings.rule,
    currentMonth: month,
    monthIncomes,
    extraIncomes,
    expenses,
    recurring,
    debts,
    debtPayments,
    fundMovements,
    emergency: {
      savedCents: settings.emergencySavedCents,
      targetCents: emergencyTargetCents(essentialMonthlyCents(needsTotals, fixedNeeds), settings.emergencyMonths),
      months: settings.emergencyMonths,
    },
    diagnosis: diagnose(buildAdvisorInput(settings, recurring, debts)),
  }
}

/** Arma el Excel (carga exceljs solo cuando hace falta) y devuelve los bytes. */
export async function buildExcelFile(db: FinanzasDB, now: Date = new Date()): Promise<ArrayBuffer> {
  const [{ default: ExcelJS }, { buildWorkbook }, data] = await Promise.all([import('exceljs'), import('./excel'), collectExportData(db, now)])
  const wb = buildWorkbook(ExcelJS, data)
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}
