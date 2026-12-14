import type { FinanzasDB } from './schema'
import { addMonths, compareMonths, currentMonthKey, dateInMonth } from '../lib/months'

/**
 * Prepara un mes: copia el ingreso vigente y genera los gastos fijos activos.
 * Solo se hace una vez por mes (si borras un gasto fijo de un mes, no vuelve a aparecer).
 * No genera meses futuros ni anteriores al primer uso de la app.
 */
export async function ensureMonth(database: FinanzasDB, month: string, now: Date = new Date()): Promise<void> {
  const settings = await database.settings.get('app')
  if (!settings) return
  if (compareMonths(month, settings.firstMonth) < 0) return
  if (compareMonths(month, currentMonthKey(now)) > 0) return

  await database.transaction(
    'rw',
    [database.initializedMonths, database.monthIncomes, database.recurring, database.expenses, database.settings],
    async () => {
      if (await database.initializedMonths.get(month)) return
      const s = await database.settings.get('app')
      if (!s) return
      if (!(await database.monthIncomes.get(month))) {
        await database.monthIncomes.put({
          month,
          grossCents: s.income.grossCents,
          deductions: s.income.deductions.map((d) => ({ ...d })),
        })
      }
      const templates = (await database.recurring.toArray()).filter((r) => r.active)
      const createdAt = Date.now()
      for (const r of templates) {
        await database.expenses.add({
          month,
          date: dateInMonth(month, r.day),
          concept: r.concept,
          amountCents: r.amountCents,
          category: r.category,
          kind: 'fijo',
          recurringId: r.id,
          createdAt,
        })
      }
      await database.initializedMonths.put({ month })
    },
  )
}

/** Prepara todos los meses desde el primer uso hasta hoy (por si no abriste la app un tiempo). */
export async function ensureMonthsUpToNow(database: FinanzasDB, now: Date = new Date()): Promise<void> {
  const settings = await database.settings.get('app')
  if (!settings) return
  const current = currentMonthKey(now)
  let m = settings.firstMonth
  let guard = 0
  while (compareMonths(m, current) <= 0 && guard < 600) {
    await ensureMonth(database, m, now)
    m = addMonths(m, 1)
    guard++
  }
}
