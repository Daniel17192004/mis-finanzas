import type { FinanzasDB, Settings } from './schema'
import { DEFAULT_RULE } from '../lib/types'
import { DEFAULT_EMERGENCY_MONTHS } from '../lib/emergency'
import { currentMonthKey } from '../lib/months'

/** Configuración inicial vacía: cada persona llena sus datos en el cuestionario de bienvenida. */
export function defaultSettings(now: Date = new Date()): Settings {
  return {
    id: 'app',
    rule: { ...DEFAULT_RULE },
    income: { grossCents: 0, deductions: [] },
    firstMonth: currentMonthKey(now),
    emergencyMonths: DEFAULT_EMERGENCY_MONTHS,
    emergencySavedCents: 0,
    emergencyMonthlyCents: 0,
    debtExtraCents: 0,
    theme: 'system',
    createdAt: now.toISOString(),
  }
}

/** Crea la configuración solo la primera vez (si no existe). */
export async function seedIfEmpty(database: FinanzasDB, now: Date = new Date()): Promise<boolean> {
  return database.transaction('rw', database.settings, async () => {
    const existing = await database.settings.get('app')
    if (existing) return false
    await database.settings.put(defaultSettings(now))
    return true
  })
}
