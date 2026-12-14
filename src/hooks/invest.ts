import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings } from '../db/schema'
import { useDiagnosis } from './advisor'
import { analyzeInvestment, type AgentResult } from '../lib/investAgent'
import { MARKET } from '../lib/market'
import { committedByMonth, cuotaLevel } from '../lib/installments'
import { computeNetIncome } from '../lib/income'
import { currentMonthKey, todayISO } from '../lib/months'

/** Junta lo que el agente necesita saber de ti. */
export function useAgent(settings: Settings): AgentResult | undefined {
  const diagnosis = useDiagnosis(settings)
  const data = useLiveQuery(async () => ({ debts: await db.debts.toArray(), installments: await db.installments.toArray() }), [])
  if (!diagnosis || !data) return undefined
  const net = computeNetIncome(settings.income.grossCents, settings.income.deductions).netCents
  const cuotas = committedByMonth(data.installments, currentMonthKey(), 1)[0].cents
  return analyzeInvestment(
    {
      emergencyMonths: diagnosis.emergencyCoverageMonths,
      recommendedMonths: diagnosis.recommendedEmergencyMonths,
      debts: data.debts.map((d) => ({ creditor: d.creditor, balanceCents: d.balanceCents, annualRatePct: d.annualRatePct })),
      cuotas: cuotaLevel(cuotas, net),
      freeCents: diagnosis.freeCents - cuotas,
    },
    MARKET,
    todayISO(),
  )
}

