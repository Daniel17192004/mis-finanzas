import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings } from '../db/schema'
import { summarizeMonth, type MonthSummary } from '../lib/summary'
import { lastNMonths, prevMonth, type MonthKey } from '../lib/months'
import type { Expense, ExtraIncome } from '../db/schema'

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get('app'), [])
}

export interface MonthData {
  expenses: Expense[]
  extras: ExtraIncome[]
  summary: MonthSummary
}

async function loadMonth(month: MonthKey, settings: Settings): Promise<MonthData> {
  const [income, extras, expenses] = await Promise.all([
    db.monthIncomes.get(month),
    db.extraIncomes.where('month').equals(month).toArray(),
    db.expenses.where('month').equals(month).toArray(),
  ])
  // Meses sin ingreso guardado (futuros o anteriores al primer uso): se muestran sin ingreso.
  const summary = summarizeMonth(income, extras, expenses, settings.rule)
  expenses.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  return { expenses, extras, summary }
}

export function useMonthData(month: MonthKey, settings: Settings | undefined): MonthData | undefined {
  return useLiveQuery(async () => (settings ? loadMonth(month, settings) : undefined), [month, settings])
}

export function usePrevMonthSummary(month: MonthKey, settings: Settings | undefined): MonthSummary | undefined {
  return useLiveQuery(
    async () => (settings ? (await loadMonth(prevMonth(month), settings)).summary : undefined),
    [month, settings],
  )
}

export interface HistoryPoint {
  month: MonthKey
  necesidad: number
  gusto: number
  deuda_ahorro: number
  netCents: number
}

export function useHistory(month: MonthKey, settings: Settings | undefined, n = 6): HistoryPoint[] | undefined {
  return useLiveQuery(async () => {
    if (!settings) return undefined
    const months = lastNMonths(month, n)
    return Promise.all(
      months.map(async (m) => {
        const { summary } = await loadMonth(m, settings)
        return { month: m, ...summary.byCategory, netCents: summary.netCents }
      }),
    )
  }, [month, settings, n])
}
