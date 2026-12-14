import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Debt, type Profile, type RecurringExpense, type Settings } from '../db/schema'
import { diagnose, type AdvisorInput, type Diagnosis } from '../lib/advisor'
import { computeNetIncome } from '../lib/income'

export function buildAdvisorInput(
  settings: Pick<Settings, 'income' | 'emergencySavedCents'> & { profile?: Omit<Profile, 'completedAt'> },
  recurring: Pick<RecurringExpense, 'amountCents' | 'category' | 'active'>[],
  debts: Pick<Debt, 'id' | 'creditor' | 'balanceCents' | 'minPaymentCents' | 'annualRatePct'>[],
): AdvisorInput {
  const active = recurring.filter((r) => r.active)
  const sum = (c: string) => active.filter((r) => r.category === c).reduce((a, r) => a + r.amountCents, 0)
  return {
    netCents: computeNetIncome(settings.income.grossCents, settings.income.deductions).netCents,
    fixedNeedsCents: sum('necesidad'),
    fixedWantsCents: sum('gusto'),
    debts: debts.map((d, i) => ({ ...d, id: d.id ?? `n${i}` })),
    emergencySavedCents: settings.emergencySavedCents,
    dependents: settings.profile?.dependents ?? 0,
    incomeType: settings.profile?.incomeType ?? 'fijo',
    goal: settings.profile?.goal ?? 'orden',
  }
}

/** Diagnóstico del asesor con los datos guardados (se actualiza solo). */
export function useDiagnosis(settings: Settings): Diagnosis | undefined {
  const data = useLiveQuery(async () => ({ recurring: await db.recurring.toArray(), debts: await db.debts.toArray() }), [])
  if (!data) return undefined
  return diagnose(buildAdvisorInput(settings, data.recurring, data.debts))
}
