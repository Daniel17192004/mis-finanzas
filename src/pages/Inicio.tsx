import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings } from '../db/schema'
import { useHistory, useMonthData, usePrevMonthSummary } from '../hooks/data'
import { compareMonthSummaries, debtOverview } from '../lib/summary'
import { formatMoney, formatPercent } from '../lib/money'
import { currentMonthKey, monthLabel, prevMonth, type MonthKey } from '../lib/months'
import { CATEGORIES, CATEGORY_LABEL } from '../lib/types'
import { STRATEGY_LABEL } from '../lib/debts'
import { Alerts } from '../components/Alerts'
import { BudgetBars } from '../components/BudgetBars'
import { CategoryDonut, HistoryBars } from '../components/Charts'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { Card, ProgressBar, SectionTitle, Stat } from '../components/ui'
import type { Tab } from '../components/BottomNav'

/** Diferencia contra el mes anterior. Gastar más es malo, salvo en deudas y ahorro. */
function Delta({ cents, goodWhenUp = false }: { cents: number; goodWhenUp?: boolean }) {
  if (cents === 0) return <span className="text-slate-500 dark:text-slate-400">igual</span>
  const more = cents > 0
  const good = more === goodWhenUp
  return (
    <span className={good ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
      {more ? '▲' : '▼'} {formatMoney(Math.abs(cents))}
    </span>
  )
}

export function Inicio({
  settings,
  month,
  onMonthChange,
  goTo,
}: {
  settings: Settings
  month: MonthKey
  onMonthChange: (m: MonthKey) => void
  goTo: (t: Tab) => void
}) {
  const data = useMonthData(month, settings)
  const prev = usePrevMonthSummary(month, settings)
  const history = useHistory(month, settings)
  const debts = useLiveQuery(() => db.debts.toArray(), [])

  if (!data) return null
  const s = data.summary
  const overview = debts ? debtOverview(debts.map((d) => ({ ...d, id: d.id! })), settings.debtExtraCents, currentMonthKey()) : undefined
  const cmp = prev ? compareMonthSummaries(s, prev) : undefined
  const hasPrevData = prev && (prev.spentCents > 0 || prev.netCents > 0)

  return (
    <div className="space-y-4">
      <MonthSwitcher month={month} onChange={onMonthChange} />

      <Card className="bg-gradient-to-br from-slate-900 to-slate-800 text-white ring-0 dark:from-slate-800 dark:to-slate-900">
        <p className="text-sm font-medium text-slate-300">Disponible este mes</p>
        <p className={`num mt-1 text-4xl font-extrabold tracking-tight ${s.availableCents < 0 ? 'text-red-300' : ''}`}>
          {formatMoney(s.availableCents)}
        </p>
        <div className="mt-4">
          <ProgressBar ratio={s.spentRatio} colorClass="bg-white" over={s.spentRatio > 1} />
          <p className="num mt-1.5 text-xs text-slate-300">{formatPercent(s.spentRatio)} gastado</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
          <div>
            <p className="text-xs text-slate-400 uppercase">Neto del mes</p>
            <p className="num text-xl font-bold">{formatMoney(s.netCents)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Gastado</p>
            <p className="num text-xl font-bold">{formatMoney(s.spentCents)}</p>
          </div>
        </div>
      </Card>

      <Alerts alerts={s.alerts} />

      <Card>
        <SectionTitle
          action={
            <button type="button" onClick={() => goTo('plan')} className="text-sm font-semibold text-need dark:text-blue-400">
              Editar
            </button>
          }
        >
          Tu regla {settings.rule.necesidad}-{settings.rule.gusto}-{settings.rule.deuda_ahorro}
        </SectionTitle>
        <BudgetBars budgets={s.budgets} />
      </Card>

      <Card>
        <SectionTitle>Por categoría</SectionTitle>
        <CategoryDonut byCategory={s.byCategory} totalCents={s.spentCents} />
      </Card>

      <Card>
        <SectionTitle>Deudas</SectionTitle>
        {!overview || overview.count === 0 ? (
          <div className="text-sm text-slate-600 dark:text-slate-300">
            <p>No tienes deudas registradas.</p>
            <button type="button" onClick={() => goTo('deudas')} className="mt-2 font-semibold text-need dark:text-blue-400">
              Agregar mis deudas →
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => goTo('deudas')} className="grid w-full grid-cols-2 gap-3 text-left">
            <Stat label="Total que debes" value={formatMoney(overview.totalCents)} />
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">Libre de deudas</p>
              {overview.freedomMonth ? (
                <>
                  <p className="mt-0.5 text-lg font-bold text-green-700 capitalize dark:text-green-400">{monthLabel(overview.freedomMonth)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {overview.months} {overview.months === 1 ? 'mes' : 'meses'} · {STRATEGY_LABEL[overview.strategy]}
                  </p>
                </>
              ) : (
                <p className="mt-0.5 text-sm font-semibold text-red-600 dark:text-red-400">Con estos pagos no terminas. Revisa tus cuotas.</p>
              )}
            </div>
          </button>
        )}
      </Card>

      <Card>
        <SectionTitle>Últimos 6 meses</SectionTitle>
        {history ? <HistoryBars data={history} /> : <div className="h-52" />}
      </Card>

      <Card>
        <SectionTitle>
          Contra {monthLabel(prevMonth(month))}
        </SectionTitle>
        {!cmp || !hasPrevData ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No hay datos del mes anterior para comparar.</p>
        ) : (
          <ul className="num space-y-2 text-sm">
            <li className="flex justify-between font-semibold">
              <span>Gasto total</span>
              <Delta cents={cmp.spentDeltaCents} />
            </li>
            {CATEGORIES.map((c) => (
              <li key={c} className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-300">{CATEGORY_LABEL[c]}</span>
                <Delta cents={cmp.byCategory[c]} goodWhenUp={c === 'deuda_ahorro'} />
              </li>
            ))}
            {cmp.netDeltaCents !== 0 && (
              <li className="flex justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-300">Ingreso neto</span>
                <span className={cmp.netDeltaCents > 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
                  {cmp.netDeltaCents > 0 ? '▲' : '▼'} {formatMoney(Math.abs(cmp.netDeltaCents))}
                </span>
              </li>
            )}
          </ul>
        )}
      </Card>
    </div>
  )
}
