import type { FinanzasDB, RecurringExpense, Settings } from './schema'
import { DEFAULT_RULE } from '../lib/types'
import { DEFAULT_EMERGENCY_MONTHS } from '../lib/emergency'
import { currentMonthKey } from '../lib/months'

/** Gastos fijos reales del usuario. */
export const SEED_RECURRING: Omit<RecurringExpense, 'id'>[] = [
  { concept: 'Plan celular', amountCents: 2800, category: 'necesidad', day: 1, active: true },
  { concept: 'Internet', amountCents: 2000, category: 'necesidad', day: 1, active: true },
  { concept: 'Luz', amountCents: 3000, category: 'necesidad', day: 1, active: true },
  { concept: 'Seguro', amountCents: 800, category: 'necesidad', day: 1, active: true },
  { concept: 'Gasolina', amountCents: 3000, category: 'necesidad', day: 1, active: true },
  { concept: 'Aporte a mi mamá', amountCents: 3000, category: 'necesidad', day: 1, active: true },
  { concept: 'iCloud + música', amountCents: 1000, category: 'gusto', day: 1, active: true },
]

export function defaultSettings(now: Date = new Date()): Settings {
  return {
    id: 'app',
    rule: { ...DEFAULT_RULE },
    income: { grossCents: 84300, deductions: [{ label: 'IESS', amountCents: 7560 }] },
    firstMonth: currentMonthKey(now),
    emergencyMonths: DEFAULT_EMERGENCY_MONTHS,
    emergencySavedCents: 0,
    emergencyMonthlyCents: 0,
    debtExtraCents: 0,
    theme: 'system',
    createdAt: now.toISOString(),
  }
}

/** Carga los datos iniciales solo la primera vez (si no existe configuración). */
export async function seedIfEmpty(database: FinanzasDB, now: Date = new Date()): Promise<boolean> {
  return database.transaction('rw', database.settings, database.recurring, async () => {
    const existing = await database.settings.get('app')
    if (existing) return false
    await database.settings.put(defaultSettings(now))
    await database.recurring.bulkAdd(SEED_RECURRING.map((r) => ({ ...r })))
    return true
  })
}
