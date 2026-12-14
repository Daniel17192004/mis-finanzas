export const DEFAULT_EMERGENCY_MONTHS = 3

/**
 * Gasto esencial mensual: promedio de lo gastado en necesidades en los meses
 * recientes con datos (máximo 3). Si no hay historial, usa los gastos fijos de necesidad.
 * Siempre se toma el mayor de ambos para no quedarse corto.
 */
export function essentialMonthlyCents(recentNeedsTotals: number[], fixedNeedsCents: number): number {
  const withData = recentNeedsTotals.filter((v) => v > 0).slice(-3)
  const avg = withData.length ? Math.round(withData.reduce((a, b) => a + b, 0) / withData.length) : 0
  return Math.max(avg, fixedNeedsCents, 0)
}

export function emergencyTargetCents(essentialMonthly: number, months: number): number {
  if (months <= 0 || essentialMonthly <= 0) return 0
  return Math.round(essentialMonthly * months)
}

export interface EmergencyProgress {
  targetCents: number
  savedCents: number
  remainingCents: number
  /** 0..1 (se limita a 1 aunque ahorres más). */
  ratio: number
  done: boolean
  /** Meses para llegar a la meta con el aporte mensual indicado (null si no hay aporte). */
  monthsToGoal: number | null
}

export function emergencyProgress(savedCents: number, targetCents: number, monthlyContributionCents = 0): EmergencyProgress {
  const saved = Math.max(0, savedCents)
  const remaining = Math.max(0, targetCents - saved)
  const ratio = targetCents > 0 ? Math.min(1, saved / targetCents) : saved > 0 ? 1 : 0
  const done = targetCents > 0 && saved >= targetCents
  let monthsToGoal: number | null
  if (remaining === 0) monthsToGoal = 0
  else if (monthlyContributionCents > 0) monthsToGoal = Math.ceil(remaining / monthlyContributionCents)
  else monthsToGoal = null
  return { targetCents, savedCents: saved, remainingCents: remaining, ratio, done, monthsToGoal }
}
