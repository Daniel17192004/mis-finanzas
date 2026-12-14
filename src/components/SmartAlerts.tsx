import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Expense, type Settings } from '../db/schema'
import { useDiagnosis } from '../hooks/advisor'
import { analyzeInvestment } from '../lib/investAgent'
import { committedByMonth, cuotaLevel } from '../lib/installments'
import { goalProgress } from '../lib/goals'
import { MARKET } from '../lib/market'
import { buildSmartAlerts, type AlertTone, type SmartAlert } from '../lib/smartAlerts'
import { formatMoney } from '../lib/money'
import { currentMonthKey, todayISO } from '../lib/months'
import { useNav } from './navContext'
import { Card, LinkButton, SectionTitle } from './ui'

const TONE: Record<AlertTone, { dot: string; label: string }> = {
  urgente: { dot: 'bg-danger', label: 'Urgente' },
  atento: { dot: 'bg-warn', label: 'Atención' },
  idea: { dot: 'bg-accent', label: 'Recomendación' },
  bien: { dot: 'bg-save', label: 'Buena noticia' },
}

/** "Avisos para ti" en Inicio (solo en el mes actual). */
export function SmartAlerts({
  settings,
  expenses,
  availableCents,
  netCents,
  limit = 3,
}: {
  settings: Settings
  expenses: Expense[]
  availableCents: number
  netCents: number
  /** Cuántos se muestran antes de "Ver todos". */
  limit?: number
}) {
  const nav = useNav()
  const diagnosis = useDiagnosis(settings)
  const data = useLiveQuery(async () => ({ debts: await db.debts.toArray(), installments: await db.installments.toArray(), goals: await db.goals.toArray() }), [])
  const [all, setAll] = useState(false)
  if (!diagnosis || !data) return null

  const today = todayISO()
  const month = currentMonthKey()
  const [thisM, nextM] = committedByMonth(data.installments, month, 2)
  const level = cuotaLevel(thisM.cents, netCents)
  const agent = analyzeInvestment(
    {
      emergencyMonths: diagnosis.emergencyCoverageMonths,
      recommendedMonths: diagnosis.recommendedEmergencyMonths,
      debts: data.debts.map((d) => ({ creditor: d.creditor, balanceCents: d.balanceCents, annualRatePct: d.annualRatePct })),
      cuotas: level,
      freeCents: diagnosis.freeCents - thisM.cents,
    },
    MARKET,
    today,
  )
  const alerts: SmartAlert[] = buildSmartAlerts(
    {
      today,
      upcoming: expenses
        .filter((e) => e.kind === 'fijo' && e.date >= today && e.month === month)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((e) => ({ concept: e.concept, date: e.date, amountCents: e.amountCents })),
      availableCents,
      cuotasLevel: level,
      cuotasThisCents: thisM.cents,
      cuotasNextCents: nextM.cents,
      goals: data.goals.map((g) => {
        const p = goalProgress(g, today)
        return { name: g.name, late: p.late, done: p.done, monthlyNeededCents: p.monthlyNeededCents }
      }),
      agent,
      market: MARKET,
    },
    (c) => formatMoney(c),
  )
  if (alerts.length === 0) return null
  const shown = all ? alerts : alerts.slice(0, limit)

  return (
    <Card>
      <SectionTitle
        subtitle="Según tus datos y el mercado de hoy"
        action={alerts.length > limit ? <LinkButton onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver los ${alerts.length}`}</LinkButton> : undefined}
      >
        Avisos para ti
      </SectionTitle>
      <ul className="space-y-2">
        {shown.map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => (a.sub ? nav.open(a.sub, a.tab) : nav.goTo(a.tab))} className="flex w-full gap-2.5 rounded-xl bg-subtle/70 p-3 text-left transition active:bg-subtle">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TONE[a.tone].dot}`} aria-label={TONE[a.tone].label} />
              <span className="min-w-0">
                <span className="block text-sm font-bold">{a.title}</span>
                <span className="mt-0.5 block text-[13px] text-ink-2">{a.detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
