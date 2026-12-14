import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings } from '../db/schema'
import { useHistory, useMonthData, usePrevMonthSummary } from '../hooks/data'
import { compareMonthSummaries, debtOverview } from '../lib/summary'
import { formatMoney, formatPercent } from '../lib/money'
import { currentMonthKey, monthLabel, prevMonth, type MonthKey } from '../lib/months'
import { CATEGORIES, CATEGORY_LABEL } from '../lib/types'
import { STRATEGY_LABEL } from '../lib/debts'
import { Alerts } from '../components/Alerts'
import { MonthPulse } from '../components/MonthPulse'
import { SmartAlerts } from '../components/SmartAlerts'
import { InstallBanner } from '../components/InstallGuide'
import { AdvisorReport, ScoreRing } from '../components/Advisor'
import { AdvisorChat } from '../components/AdvisorChat'
import { Sheet } from '../components/Sheet'
import { useDiagnosis } from '../hooks/advisor'
import { HEALTH_LABEL } from '../lib/advisor'
import { BudgetBars } from '../components/BudgetBars'
import { CategoryDonut, HistoryBars } from '../components/Charts'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { ArrowDownRight, ArrowUpRight, ChevronRight, FlagIcon } from '../components/icons'
import { CAT_STYLE } from '../components/catStyle'
import { Card, LinkButton, PageHeader, ProgressBar, SectionTitle, Segmented } from '../components/ui'
import type { Tab } from '../components/BottomNav'

function greeting(now = new Date()): string {
  const h = now.getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

/** Diferencia contra el mes anterior. Gastar más es malo, salvo en deudas y ahorro. */
function Delta({ cents, goodWhenUp = false }: { cents: number; goodWhenUp?: boolean }) {
  if (cents === 0) return <span className="text-muted">Igual</span>
  const more = cents > 0
  const good = more === goodWhenUp
  const Icon = more ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`inline-flex items-center gap-1 font-bold ${good ? 'text-accent' : 'text-danger'}`}>
      <Icon width={15} height={15} strokeWidth={2.4} />
      {formatMoney(Math.abs(cents))}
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
  const diagnosis = useDiagnosis(settings)
  const [advisorOpen, setAdvisorOpen] = useState(false)
  const [advisorTab, setAdvisorTab] = useState<'plan' | 'chat'>('plan')

  if (!data) return null
  const s = data.summary
  const overview = debts ? debtOverview(debts.map((d) => ({ ...d, id: d.id! })), settings.debtExtraCents, currentMonthKey()) : undefined
  const cmp = prev ? compareMonthSummaries(s, prev) : undefined
  const hasPrevData = prev && (prev.spentCents > 0 || prev.netCents > 0)
  const negative = s.availableCents < 0

  return (
    <div className="page">
      <PageHeader subtitle={settings.profile?.name ? `${greeting()}, ${settings.profile.name}` : greeting()} title="Tu resumen" />
      <div className="span-all space-y-3">
        <InstallBanner compact />
        <MonthSwitcher month={month} onChange={onMonthChange} />
      </div>

      <section className="hero-glow animate-rise span-all relative overflow-hidden rounded-[22px] p-4.5 text-hero-ink">
        <p className="text-sm font-semibold text-hero-muted">Disponible este mes</p>
        <p className={`num mt-1 text-[38px] leading-none font-extrabold lg:text-[44px] tracking-tight ${negative ? 'text-[#f2a093]' : ''}`}>
          {formatMoney(s.availableCents)}
        </p>
        <div className="mt-4">
          <div className="mb-2 flex justify-between text-xs font-semibold text-hero-muted">
            <span className="num">{formatPercent(s.spentRatio)} gastado</span>
            <span className="num">{formatPercent(Math.max(0, 1 - s.spentRatio))} libre</span>
          </div>
          <ProgressBar ratio={s.spentRatio} colorClass="bg-[#a9ba6c]" over={s.spentRatio > 1} track="bg-white/12" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
          <div>
            <p className="text-xs font-semibold text-hero-muted">Neto del mes</p>
            <p className="num mt-0.5 text-xl font-extrabold">{formatMoney(s.netCents)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-hero-muted">Gastado</p>
            <p className="num mt-0.5 text-xl font-extrabold">{formatMoney(s.spentCents)}</p>
          </div>
        </div>
      </section>

      {s.alerts.length > 0 && (
        <div className="span-all">
          <Alerts alerts={s.alerts} />
        </div>
      )}

      {month === currentMonthKey() && s.netCents > 0 && (
        <MonthPulse expenses={data.expenses} month={month} availableCents={s.availableCents} netCents={s.netCents} />
      )}

      {month === currentMonthKey() && (
        <SmartAlerts settings={settings} expenses={data.expenses} availableCents={s.availableCents} netCents={s.netCents} goTo={goTo} />
      )}

      {diagnosis && (
        <Card>
          <SectionTitle
            action={
              <LinkButton
                onClick={() => {
                  setAdvisorTab('chat')
                  setAdvisorOpen(true)
                }}
              >
                Pregúntame
              </LinkButton>
            }
          >
            Tu asesor
          </SectionTitle>
          <button
            type="button"
            onClick={() => {
              setAdvisorTab('plan')
              setAdvisorOpen(true)
            }}
            className="flex w-full items-center gap-4 text-left"
          >
            <ScoreRing score={diagnosis.score} level={diagnosis.level} size={64} />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-muted">Salud financiera: {HEALTH_LABEL[diagnosis.level]}</span>
              <span className="mt-0.5 block font-bold text-ink">Siguiente paso: {diagnosis.steps[0].title}</span>
              <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{diagnosis.steps[0].detail}</span>
            </span>
            <ChevronRight width={18} height={18} className="shrink-0 text-faint" />
          </button>
        </Card>
      )}

      <Card>
        <SectionTitle action={<LinkButton onClick={() => goTo('plan')}>Editar</LinkButton>} subtitle="Cómo va tu presupuesto del mes">
          Tu regla {settings.rule.necesidad}-{settings.rule.gusto}-{settings.rule.deuda_ahorro}
        </SectionTitle>
        <BudgetBars budgets={s.budgets} />
      </Card>

      <Card>
        <SectionTitle>Por categoría</SectionTitle>
        <CategoryDonut byCategory={s.byCategory} totalCents={s.spentCents} />
      </Card>

      <Card>
        <SectionTitle action={overview && overview.count > 0 ? <LinkButton onClick={() => goTo('deudas')}>Ver plan</LinkButton> : undefined}>
          Deudas
        </SectionTitle>
        {!overview || overview.count === 0 ? (
          <button type="button" onClick={() => goTo('deudas')} className="flex w-full items-center gap-3 rounded-2xl bg-subtle p-4 text-left active:bg-line">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <FlagIcon width={20} height={20} />
            </span>
            <span className="flex-1">
              <span className="block font-bold">Agrega tus deudas</span>
              <span className="text-sm text-muted">Te digo cuál atacar primero y cuándo quedas libre.</span>
            </span>
            <ChevronRight width={18} height={18} className="text-faint" />
          </button>
        ) : (
          <button type="button" onClick={() => goTo('deudas')} className="grid w-full grid-cols-2 gap-4 text-left">
            <div>
              <p className="text-xs font-semibold text-muted">Total que debes</p>
              <p className="num mt-0.5 text-2xl font-extrabold text-wine">{formatMoney(overview.totalCents)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted">Libre de deudas</p>
              {overview.freedomMonth ? (
                <>
                  <p className="mt-0.5 text-xl font-extrabold text-accent capitalize">{monthLabel(overview.freedomMonth)}</p>
                  <p className="text-xs text-muted">
                    {overview.months} {overview.months === 1 ? 'mes' : 'meses'} · {STRATEGY_LABEL[overview.strategy]}
                  </p>
                </>
              ) : (
                <p className="mt-0.5 text-sm font-bold text-danger">Con estos pagos no terminas. Revisa tus cuotas.</p>
              )}
            </div>
          </button>
        )}
      </Card>

      <Card>
        <SectionTitle subtitle="Gasto por categoría">Últimos 6 meses</SectionTitle>
        {history ? <HistoryBars data={history} /> : <div className="h-52" />}
      </Card>

      <Card>
        <SectionTitle>Contra {monthLabel(prevMonth(month))}</SectionTitle>
        {!cmp || !hasPrevData ? (
          <p className="text-sm text-muted">No hay datos del mes anterior para comparar.</p>
        ) : (
          <ul className="num divide-y divide-line text-sm">
            <li className="flex justify-between py-2.5 font-bold">
              <span>Gasto total</span>
              <Delta cents={cmp.spentDeltaCents} />
            </li>
            {CATEGORIES.map((c) => (
              <li key={c} className="flex justify-between py-2.5">
                <span className="flex items-center gap-2 text-ink-2">
                  <span className={`h-2 w-2 rounded-full ${CAT_STYLE[c].dot}`} />
                  {CATEGORY_LABEL[c]}
                </span>
                <Delta cents={cmp.byCategory[c]} goodWhenUp={c === 'deuda_ahorro'} />
              </li>
            ))}
            {cmp.netDeltaCents !== 0 && (
              <li className="flex justify-between py-2.5">
                <span className="text-ink-2">Ingreso neto</span>
                <Delta cents={cmp.netDeltaCents} goodWhenUp />
              </li>
            )}
          </ul>
        )}
      </Card>

      {advisorOpen && diagnosis && (
        <Sheet title="Tu asesor" onClose={() => setAdvisorOpen(false)}>
          <div className="mb-5">
            <Segmented
              ariaLabel="Sección del asesor"
              value={advisorTab}
              onChange={setAdvisorTab}
              options={[
                { value: 'plan', label: 'Mi plan' },
                { value: 'chat', label: 'Pregúntame' },
              ]}
            />
          </div>
          {advisorTab === 'plan' ? <AdvisorReport d={diagnosis} /> : <AdvisorChat settings={settings} diagnosis={diagnosis} />}
        </Sheet>
      )}
    </div>
  )
}
