import { useState } from 'react'
import { displayName } from '../lib/account'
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
import { AdvisorReport, ScoreRing } from '../components/Advisor'
import { AdvisorChat } from '../components/AdvisorChat'
import { Sheet } from '../components/Sheet'
import { useDiagnosis } from '../hooks/advisor'
import { HEALTH_LABEL } from '../lib/advisor'
import { BudgetBars } from '../components/BudgetBars'
import { CategoryDonut, HistoryBars } from '../components/Charts'
import { MonthSwitcher } from '../components/MonthSwitcher'
import { ArrowDownRight, ArrowUpRight, CardIcon, ChartIcon, DocIcon, PiggyIcon, PlusIcon, ShieldIcon, SparkIcon, TrendIcon, UserIcon } from '../components/icons'
import { monthInsights } from '../lib/insights'
import { CAT_STYLE } from '../components/catStyle'
import { Card, EmptyState, LinkButton, ListRow, PageHeader, ProgressBar, SectionTitle, Segmented } from '../components/ui'
import type { Tab } from '../components/BottomNav'
import { MenuGroup, MenuRow, QuickAction, SubPage } from '../components/nav'
import { useNav } from '../components/navContext'
import { ExpenseForm } from '../components/ExpenseForm'
import { detailSummary } from '../lib/bankEmails'
import { CATEGORY_SINGULAR } from '../lib/types'
import { todayISO, shortDate } from '../lib/months'
import type { Expense } from '../db/schema'

/** "Hoy", "Ayer" o la fecha corta. */
function dayLabel(date: string, today: string): string {
  if (date === today) return 'Hoy'
  const y = new Date(`${today}T12:00:00`)
  y.setDate(y.getDate() - 1)
  const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
  return date === yesterday ? 'Ayer' : shortDate(date)
}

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
  onAdd,
}: {
  settings: Settings
  month: MonthKey
  onMonthChange: (m: MonthKey) => void
  goTo: (t: Tab) => void
  onAdd: () => void
}) {
  const nav = useNav()
  if (nav.sub === 'reportes') return <Reports settings={settings} month={month} onMonthChange={onMonthChange} />
  if (nav.sub === 'asesor') return <AdvisorPage settings={settings} />
  return <Home settings={settings} month={month} onMonthChange={onMonthChange} goTo={goTo} onAdd={onAdd} />
}

function Home({
  settings,
  month,
  onMonthChange,
  goTo,
  onAdd,
}: {
  settings: Settings
  month: MonthKey
  onMonthChange: (m: MonthKey) => void
  goTo: (t: Tab) => void
  onAdd: () => void
}) {
  const nav = useNav()
  const data = useMonthData(month, settings)
  const debts = useLiveQuery(() => db.debts.toArray(), [])
  const diagnosis = useDiagnosis(settings)
  const [editing, setEditing] = useState<Expense | null>(null)

  if (!data) return null
  const s = data.summary
  const overview = debts ? debtOverview(debts.map((d) => ({ ...d, id: d.id! })), settings.debtExtraCents, currentMonthKey()) : undefined
  const negative = s.availableCents < 0
  const isCurrent = month === currentMonthKey()
  const today = todayISO()
  const recent = data.expenses
    .filter((e) => !isCurrent || e.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .slice(0, 5)
  const name = displayName(settings.profile?.name)
  // Cuánto puedes gastar al día sin pasarte (solo en el mes actual, con ingreso y saldo).
  const daysLeft = isCurrent ? monthInsights(data.expenses, month, today).daysLeft : 0
  const perDay = isCurrent && s.netCents > 0 && s.availableCents > 0 && daysLeft > 0 ? Math.floor(s.availableCents / daysLeft) : null

  return (
    <div className="page">
      <PageHeader
        subtitle={greeting()}
        title={name ? `Hola, ${name}` : 'Hola'}
        action={
          <button
            type="button"
            onClick={() => goTo('ajustes')}
            aria-label="Tu perfil y ajustes"
            className="hero-glow flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[17px] font-extrabold text-hero-ink shadow-[0_6px_16px_-8px_rgba(20,20,18,0.6)] transition active:scale-95"
          >
            {name ? name.slice(0, 1) : <UserIcon width={20} height={20} />}
          </button>
        }
      />
      <div className="span-all">
        <MonthSwitcher month={month} onChange={onMonthChange} />
      </div>

      <section className="hero-glow animate-rise span-all relative overflow-hidden rounded-[24px] p-5 text-hero-ink">
        <p className="text-[13px] font-semibold text-hero-muted">Disponible {isCurrent ? 'este mes' : 'en el mes'}</p>
        <p className={`num mt-1.5 text-[40px] leading-none font-extrabold tracking-tight lg:text-[46px] ${negative ? 'text-[#f2a093]' : ''}`}>
          {formatMoney(s.availableCents)}
        </p>
        {perDay !== null && (
          <p className="num mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-hero-ink">
            <span className="h-1.5 w-1.5 rounded-full bg-[#a9ba6c]" />
            Puedes gastar {formatMoney(perDay)} al día · {daysLeft === 1 ? 'queda 1 día' : `quedan ${daysLeft} días`}
          </p>
        )}
        <div className="mt-4">
          <ProgressBar ratio={s.spentRatio} colorClass="bg-[#a9ba6c]" over={s.spentRatio > 1} track="bg-white/12" />
          <div className="mt-2 flex justify-between text-[11.5px] font-semibold text-hero-muted">
            <span className="num">{formatPercent(s.spentRatio)} gastado</span>
            <span className="num">{formatPercent(Math.max(0, 1 - s.spentRatio))} libre</span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-3.5">
          <div>
            <p className="text-[11.5px] font-semibold text-hero-muted">Ingreso neto</p>
            <p className="num mt-0.5 text-lg font-extrabold">{formatMoney(s.netCents)}</p>
          </div>
          <div>
            <p className="text-[11.5px] font-semibold text-hero-muted">Gastado</p>
            <p className="num mt-0.5 text-lg font-extrabold">{formatMoney(s.spentCents)}</p>
          </div>
        </div>
      </section>

      <nav aria-label="Accesos rápidos" className="span-all grid grid-cols-4 gap-2 px-1 py-1">
        <QuickAction icon={PlusIcon} label="Agregar gasto" onClick={onAdd} />
        <QuickAction icon={ChartIcon} label="Mis reportes" tone="gold" onClick={() => nav.open('reportes')} />
        <QuickAction icon={PiggyIcon} label="Mis metas" tone="sky" onClick={() => nav.open('metas', 'plan')} />
        <QuickAction icon={TrendIcon} label="Invertir" tone="wine" onClick={() => nav.open('invertir', 'plan')} />
      </nav>

      {s.alerts.length > 0 && (
        <div className="span-all">
          <Alerts alerts={s.alerts} />
        </div>
      )}

      {isCurrent && <SmartAlerts settings={settings} expenses={data.expenses} availableCents={s.availableCents} netCents={s.netCents} limit={2} />}

      <MenuGroup title="Para ti">
        {diagnosis && (
          <MenuRow
            icon={SparkIcon}
            tone="wine"
            title="Tu asesor"
            detail={`Siguiente paso: ${diagnosis.steps[0].title}`}
            value={`${diagnosis.score}/100`}
            valueTone={diagnosis.score >= 70 ? 'good' : diagnosis.score >= 40 ? 'warn' : 'bad'}
            onClick={() => nav.open('asesor')}
          />
        )}
        <MenuRow
          icon={CardIcon}
          tone="ink"
          title="Deudas"
          detail={
            !overview || overview.count === 0
              ? 'Agrégalas y te digo cuál pagar primero'
              : overview.freedomMonth
                ? `Libre en ${monthLabel(overview.freedomMonth)} · ${STRATEGY_LABEL[overview.strategy]}`
                : 'Con estos pagos no terminas: revisa tus cuotas'
          }
          value={overview && overview.count > 0 ? formatMoney(overview.totalCents) : undefined}
          valueTone={overview && overview.count > 0 ? 'bad' : undefined}
          onClick={() => goTo('deudas')}
        />
        {diagnosis && (
          <MenuRow
            icon={ShieldIcon}
            tone="olive"
            title="Fondo de emergencia"
            detail={`Cubre ${diagnosis.emergencyCoverageMonths.toFixed(1).replace('.', ',')} de ${diagnosis.recommendedEmergencyMonths} meses de gastos`}
            onClick={() => nav.open('fondo', 'plan')}
          />
        )}
        <MenuRow icon={DocIcon} tone="sky" title="Conciliar con el banco" detail="Compara tu estado de cuenta en PDF" onClick={() => nav.open('conciliar', 'gastos')} />
      </MenuGroup>

      <Card className="!px-0 !pb-1.5">
        <div className="px-4">
          <SectionTitle action={<LinkButton onClick={() => goTo('gastos')}>Ver todos</LinkButton>}>Últimos movimientos</SectionTitle>
        </div>
        {recent.length === 0 ? (
          <div className="px-4 pb-3">
            <EmptyState icon={<CardIcon width={22} height={22} />} title="Sin gastos todavía">Toca “Agregar gasto” para registrar el primero.</EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {recent.map((e) => (
              <li key={e.id}>
                <ListRow
                  barClass={CAT_STYLE[e.category].bar}
                  title={e.concept}
                  subtitle={`${dayLabel(e.date, today)} · ${e.detail ? detailSummary(e.detail) : CATEGORY_SINGULAR[e.category]}`}
                  amount={formatMoney(e.amountCents)}
                  onClick={() => setEditing(e)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editing && (
        <Sheet title="Editar gasto" onClose={() => setEditing(null)}>
          <ExpenseForm key={editing.id} expense={editing} onDone={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  )
}

/** "Mis reportes": todo el análisis del mes en su propia pantalla. */
function Reports({ settings, month, onMonthChange }: { settings: Settings; month: MonthKey; onMonthChange: (m: MonthKey) => void }) {
  const nav = useNav()
  const data = useMonthData(month, settings)
  const prev = usePrevMonthSummary(month, settings)
  const history = useHistory(month, settings)
  if (!data) return null
  const s = data.summary
  const cmp = prev ? compareMonthSummaries(s, prev) : undefined
  const hasPrevData = prev && (prev.spentCents > 0 || prev.netCents > 0)
  return (
    <SubPage title="Mis reportes" subtitle="Cómo va tu dinero este mes y cómo vienes de los anteriores.">
      <MonthSwitcher month={month} onChange={onMonthChange} />

      {month === currentMonthKey() && s.netCents > 0 && (
        <MonthPulse expenses={data.expenses} month={month} availableCents={s.availableCents} netCents={s.netCents} />
      )}

      <Card>
        <SectionTitle action={<LinkButton onClick={() => nav.open('presupuesto', 'plan')}>Editar</LinkButton>} subtitle="Cómo va tu presupuesto del mes">
          Tu regla {settings.rule.necesidad}-{settings.rule.gusto}-{settings.rule.deuda_ahorro}
        </SectionTitle>
        <BudgetBars budgets={s.budgets} />
      </Card>

      <Card>
        <SectionTitle>Por categoría</SectionTitle>
        <CategoryDonut byCategory={s.byCategory} totalCents={s.spentCents} />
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
    </SubPage>
  )
}

/** Tu asesor: diagnóstico, pasos y preguntas rápidas. */
// Pestaña del asesor que se vio por última vez (para volver a la conversación).
let advisorTab: 'plan' | 'chat' = 'plan'

function AdvisorPage({ settings }: { settings: Settings }) {
  const diagnosis = useDiagnosis(settings)
  const [tab, setTabState] = useState<'plan' | 'chat'>(advisorTab)
  const setTab = (t: 'plan' | 'chat') => {
    advisorTab = t
    setTabState(t)
  }
  return (
    <SubPage title="Tu asesor" subtitle="Tu salud financiera, el siguiente paso y respuestas a lo que le preguntes.">
      {!diagnosis ? null : (
        <>
          <Card>
            <div className="flex items-center gap-4">
              <ScoreRing score={diagnosis.score} level={diagnosis.level} size={68} />
              <div className="min-w-0">
                <p className="eyebrow">Salud financiera</p>
                <p className="text-lg font-extrabold">{HEALTH_LABEL[diagnosis.level]}</p>
                <p className="mt-0.5 text-sm text-muted">Siguiente paso: {diagnosis.steps[0].title}</p>
              </div>
            </div>
          </Card>
          <Segmented
            ariaLabel="Sección del asesor"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'plan', label: 'Mi plan' },
              { value: 'chat', label: 'Pregúntame' },
            ]}
          />
          <Card>{tab === 'plan' ? <AdvisorReport d={diagnosis} /> : <AdvisorChat settings={settings} diagnosis={diagnosis} />}</Card>
        </>
      )}
    </SubPage>
  )
}
