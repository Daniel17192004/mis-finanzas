import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Debt, type Settings } from '../db/schema'
import { deleteDebtPayment, updateSettings } from '../db/actions'
import {
  amortize,
  compareStrategies,
  debtsWithProblems,
  neverReasonText,
  recommendTarget,
  STRATEGY_LABEL,
  type Strategy,
  type StrategyResult,
} from '../lib/debts'
import { centsToInput, formatMoney, formatPercent } from '../lib/money'
import { addMonths, currentMonthKey, monthLabel, shortDate } from '../lib/months'
import { validateAmount } from '../lib/validation'
import { Sheet } from '../components/Sheet'
import { DebtForm, PaymentForm } from '../components/DebtForms'
import { Installments } from '../components/Installments'
import { useMonthData } from '../hooks/data'
import { freeOfInstallmentsMonth, installmentStatus } from '../lib/installments'
import { debtOverview } from '../lib/summary'
import { MenuGroup, MenuRow, SubPage } from '../components/nav'
import { useNav } from '../components/navContext'
import { Button, Card, EmptyState, Field, MoneyInput, PageHeader, ProgressBar, SectionTitle, Segmented, Stat } from '../components/ui'
import { showToast, toastError } from '../components/toast'
import { AlertOctagon, CardIcon, CheckCircle, FlagIcon, PlusIcon, TargetIcon } from '../components/icons'

const rateText = (r: number) => `${String(r).replace('.', ',')} %`

function DebtCard({ debt, onPay, onEdit }: { debt: Debt; onPay: () => void; onEdit: () => void }) {
  const payments = useLiveQuery(() => db.debtPayments.where('debtId').equals(debt.id!).reverse().sortBy('date'), [debt.id])
  const [showPayments, setShowPayments] = useState(false)
  const paid = debt.originalBalanceCents - debt.balanceCents
  const ratio = debt.originalBalanceCents > 0 ? paid / debt.originalBalanceCents : 0
  const r = amortize(debt.balanceCents, debt.annualRatePct, debt.minPaymentCents)
  const done = debt.balanceCents <= 0

  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold tracking-tight">{debt.creditor}</p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold">
            <span className="num rounded-full bg-subtle px-2 py-0.5 text-ink-2">Cuota {formatMoney(debt.minPaymentCents)}</span>
            <span className="num rounded-full bg-wine-soft px-2 py-0.5 text-wine-ink">Tasa {rateText(debt.annualRatePct)}</span>
          </div>
        </div>
        <button type="button" onClick={onEdit} className="-mt-1 -mr-2 rounded-lg px-2 py-1 text-sm font-bold text-accent">
          Editar
        </button>
      </div>
      <p className={`num mt-4 text-[32px] leading-none font-extrabold tracking-tight ${done ? 'text-accent' : 'text-ink'}`}>
        {done ? '¡Pagada!' : formatMoney(debt.balanceCents)}
      </p>
      <div className="mt-4">
        <ProgressBar ratio={ratio} colorClass="bg-save" />
        <p className="num mt-1.5 text-xs font-semibold text-muted">
          Pagado {formatMoney(paid)} de {formatMoney(debt.originalBalanceCents)} ({formatPercent(ratio)})
        </p>
      </div>
      {!done &&
        (r.status === 'ok' ? (
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-subtle p-4">
            <Stat label="Pagando la cuota" value={`${r.months} ${r.months === 1 ? 'mes' : 'meses'}`} />
            <Stat label="Interés total" value={formatMoney(r.totalInterestCents)} />
            <p className="col-span-2 -mt-1 text-xs text-muted">
              Terminas en {monthLabel(addMonths(currentMonthKey(), r.months))} si solo pagas la cuota.
            </p>
          </div>
        ) : (
          <p role="alert" className="mt-3 flex items-start gap-3 rounded-2xl bg-danger-soft p-4 text-sm font-semibold text-danger-ink">
            {neverReasonText(r)}
          </p>
        ))}
      <div className="mt-4 flex gap-2">
        {!done && (
          <Button className="flex-1" onClick={onPay}>
            Registrar pago
          </Button>
        )}
        {payments && payments.length > 0 && (
          <Button variant="secondary" className={done ? 'flex-1' : ''} onClick={() => setShowPayments((v) => !v)} aria-expanded={showPayments}>
            Pagos ({payments.length})
          </Button>
        )}
      </div>
      {showPayments && payments && (
        <ul className="mt-3 divide-y divide-line text-sm">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between py-2">
              <span>{shortDate(p.date)}</span>
              <span className="flex items-center gap-3">
                <span className="num font-semibold">{formatMoney(p.amountCents)}</span>
                <button
                  type="button"
                  className="text-xs font-semibold text-danger"
                  onClick={async () => {
                    if (!window.confirm('¿Borrar este pago? El saldo de la deuda volverá a subir.')) return
                    try {
                      await deleteDebtPayment(db, p.id!)
                      showToast('Pago borrado')
                    } catch (err) {
                      toastError(err)
                    }
                  }}
                >
                  Borrar
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function ResultColumn({ title, months, interest, savings, feasible, highlight }: {
  title: string
  months: number
  interest: number
  savings: number | null
  feasible: boolean
  highlight?: boolean
}) {
  return (
    <div className={`rounded-2xl p-3 ${highlight ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle'}`}>
      <p className="text-xs font-bold text-muted">{title}</p>
      {highlight && <p className="mt-1 inline-block rounded-full bg-accent px-2 py-px text-[10px] font-bold text-white dark:text-bg">Recomendada</p>}
      {feasible ? (
        <>
          <p className="mt-1.5 text-sm leading-tight font-extrabold capitalize">{monthLabel(addMonths(currentMonthKey(), months))}</p>
          <p className="text-xs text-muted">{months} meses</p>
          <p className="num mt-2 text-xs text-muted">Interés</p>
          <p className="num text-sm font-bold">{formatMoney(interest)}</p>
          {savings !== null && savings > 0 && <p className="num mt-1 text-xs font-semibold text-accent">Ahorras {formatMoney(savings)}</p>}
        </>
      ) : (
        <p className="mt-1 text-sm font-semibold text-danger">No terminas nunca</p>
      )}
    </div>
  )
}

function PayoffOrder({ result }: { result: StrategyResult }) {
  return (
    <ol className="space-y-2">
      {result.payoffs.map((p, i) => (
        <li key={String(p.id)} className="flex items-center gap-3 text-sm">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-on-primary">
            {i + 1}
          </span>
          <span className="flex-1">{p.creditor}</span>
          <span className="font-semibold text-muted capitalize">{monthLabel(addMonths(currentMonthKey(), p.month))}</span>
        </li>
      ))}
    </ol>
  )
}

function Simulator({ debts, settings }: { debts: Debt[]; settings: Settings }) {
  const [extraText, setExtraText] = useState(centsToInput(settings.debtExtraCents))
  const [error, setError] = useState<string>()
  const parsed = validateAmount(extraText, { label: 'El pago extra', allowZero: true })
  const extra = parsed.ok ? parsed.value : settings.debtExtraCents
  const active = debts.filter((d) => d.balanceCents > 0).map((d) => ({ ...d, id: d.id! }))
  const c = compareStrategies(active, extra)
  const [view, setView] = useState<Strategy>(c.recommended)
  const target = recommendTarget(active, view)
  const problems = debtsWithProblems(active)

  async function saveExtra() {
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    setError(undefined)
    if (parsed.value === settings.debtExtraCents) return
    try {
      await updateSettings(db, { debtExtraCents: parsed.value })
      showToast('Pago extra guardado en tu plan')
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <Card>
      <SectionTitle>Simulador: ¿y si pago más?</SectionTitle>
      <Field label="Pago extra al mes" error={error} hint={`Sumado a tus cuotas mínimas: ${formatMoney(c.avalanche.monthlyBudgetCents)} al mes en total.`}>
        <MoneyInput value={extraText} onChange={(e) => setExtraText(e.target.value)} onBlur={saveExtra} invalid={!!error} />
      </Field>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <ResultColumn title="Solo mínimos" months={c.baseline.months} interest={c.baseline.totalInterestCents} savings={null} feasible={c.baseline.feasible} />
        <ResultColumn
          title="Avalancha"
          months={c.avalanche.months}
          interest={c.avalanche.totalInterestCents}
          savings={c.avalancheSavingsCents}
          feasible={c.avalanche.feasible}
          highlight={c.recommended === 'avalanche'}
        />
        <ResultColumn
          title="Bola de nieve"
          months={c.snowball.months}
          interest={c.snowball.totalInterestCents}
          savings={c.snowballSavingsCents}
          feasible={c.snowball.feasible}
          highlight={c.recommended === 'snowball'}
        />
      </div>

      <div className="mt-4 rounded-2xl bg-accent-soft p-4 text-sm text-accent-ink">
        <p className="font-bold">Recomendación: {STRATEGY_LABEL[c.recommended]}</p>
        <p className="mt-1">{c.reason}</p>
      </div>

      {problems.length > 0 && (
        <p role="alert" className="mt-3 flex items-start gap-3 rounded-2xl bg-danger-soft p-4 text-sm font-semibold text-danger-ink">
          <AlertOctagon width={20} height={20} className="mt-px shrink-0" />
          <span>La cuota de {problems.map((p) => p.creditor).join(', ')} no cubre ni el interés del mes: esa deuda crece sola. Atácala o negocia la cuota.</span>
        </p>
      )}

      {active.length > 1 && (
        <div className="mt-5">
          <Segmented
            ariaLabel="Ver estrategia"
            value={view}
            onChange={setView}
            options={[
              { value: 'avalanche', label: 'Avalancha' },
              { value: 'snowball', label: 'Bola de nieve' },
            ]}
          />
          <p className="mt-2 text-xs text-muted">
            {view === 'avalanche' ? 'Primero la tasa más alta: pagas menos interés.' : 'Primero el saldo más chico: ganas impulso rápido.'}
          </p>
        </div>
      )}
      {target && (
        <div className="mt-3 rounded-2xl bg-subtle p-3.5 text-sm">
          <p className="flex items-center gap-2 font-bold">
            <TargetIcon width={18} height={18} className="text-wine" />
            Ataca primero: {target.debt.creditor}
          </p>
          <p className="mt-1 text-ink-2">{target.reason}</p>
          <p className="mt-1 text-ink-2">
            Paga el mínimo en todas las demás y pon {formatMoney(extra)} extra aquí. Cuando la termines, su cuota pasa a la siguiente.
          </p>
        </div>
      )}
      {c[view].feasible && c[view].payoffs.length > 1 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold">Orden en que te liberas</p>
          <PayoffOrder result={c[view]} />
        </div>
      )}
    </Card>
  )
}

export function Deudas({ settings }: { settings: Settings }) {
  const nav = useNav()
  const debts = useLiveQuery(() => db.debts.toArray(), [])
  const [sheet, setSheet] = useState<{ type: 'new' } | { type: 'edit' | 'pay'; debt: Debt } | null>(null)
  const monthData = useMonthData(currentMonthKey(), settings)
  const inst = useLiveQuery(async () => {
    const list = await db.installments.toArray()
    const month = currentMonthKey()
    return {
      pending: list.reduce((a, p) => a + installmentStatus(p, month).remainingCents, 0),
      active: list.filter((p) => !installmentStatus(p, month).done).length,
      free: freeOfInstallmentsMonth(list, month),
    }
  }, [])
  if (!debts) return null
  const active = debts.filter((d) => d.balanceCents > 0)
  const total = active.reduce((a, d) => a + d.balanceCents, 0)
  const minTotal = active.reduce((a, d) => a + d.minPaymentCents, 0)
  const sorted = [...debts].sort((a, b) => (a.balanceCents > 0 ? 0 : 1) - (b.balanceCents > 0 ? 0 : 1) || b.annualRatePct - a.annualRatePct)
  const overview = debtOverview(debts.map((d) => ({ ...d, id: d.id! })), settings.debtExtraCents, currentMonthKey())

  if (nav.sub === 'diferidos') {
    return (
      <SubPage title="Compras diferidas" subtitle="Lo que compraste en cuotas con tarjeta o en almacenes, y cuánto de tus próximos meses ya está comprometido.">
        <Installments netCents={monthData?.summary.netCents ?? 0} />
      </SubPage>
    )
  }
  if (nav.sub === 'plan') {
    return (
      <SubPage title="Tu plan para salir" subtitle="Cuál deuda atacar primero, cuándo quedas libre y cuánto ahorras pagando un poco más.">
        {active.length > 0 ? (
          <Simulator key={settings.debtExtraCents} debts={debts} settings={settings} />
        ) : (
          <EmptyState title="No tienes deudas activas" icon={<CheckCircle width={24} height={24} />}>
            Cuando registres una deuda, aquí verás tu plan para pagarla.
          </EmptyState>
        )}
      </SubPage>
    )
  }

  return (
    <div className="page">
      <PageHeader title="Deudas" subtitle="Tu plan para quedar libre" action={
          <Button variant="secondary" className="min-h-10 shrink-0 rounded-full px-3.5 py-2 text-sm whitespace-nowrap" onClick={() => setSheet({ type: 'new' })}>
            <PlusIcon width={17} height={17} />
            Deuda
          </Button>
        } />

      <section className="hero-glow animate-rise span-all rounded-[24px] p-5 text-hero-ink">
        <p className="text-[13px] font-semibold text-hero-muted">Total que debes</p>
        <p className="num mt-1.5 text-[38px] leading-none font-extrabold tracking-tight">{formatMoney(total)}</p>
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-3.5">
          <div>
            <p className="text-[11.5px] font-semibold text-hero-muted">Cuotas mínimas</p>
            <p className="num mt-0.5 text-lg font-extrabold">{formatMoney(minTotal)}<span className="text-xs font-semibold text-hero-muted"> /mes</span></p>
          </div>
          <div>
            <p className="text-[11.5px] font-semibold text-hero-muted">Diferidos por pagar</p>
            <p className="num mt-0.5 text-lg font-extrabold">{formatMoney(inst?.pending ?? 0)}</p>
          </div>
        </div>
      </section>

      <MenuGroup>
        <MenuRow
          icon={TargetIcon}
          tone="olive"
          title="Tu plan para salir"
          detail={
            active.length === 0
              ? 'Sin deudas activas'
              : overview.freedomMonth
                ? `Libre en ${monthLabel(overview.freedomMonth)} · ${STRATEGY_LABEL[overview.strategy]}`
                : 'Con estos pagos no terminas: revísalo'
          }
          valueTone={active.length > 0 && !overview.freedomMonth ? 'bad' : undefined}
          onClick={() => nav.open('plan')}
        />
        <MenuRow
          icon={CardIcon}
          tone="wine"
          title="Compras diferidas"
          detail={
            inst && inst.active > 0
              ? `${inst.active} ${inst.active === 1 ? 'compra' : 'compras'} en cuotas${inst.free ? ` · libre en ${monthLabel(inst.free)}` : ''}`
              : 'Registra lo que compraste a 3, 6 o 12 meses'
          }
          value={inst && inst.pending > 0 ? formatMoney(inst.pending) : undefined}
          onClick={() => nav.open('diferidos')}
        />
      </MenuGroup>

      {debts.length === 0 ? (
        <EmptyState title="Todavía no registras deudas" icon={<FlagIcon width={24} height={24} />}>
          Agrega cada deuda con su saldo, cuota mínima y tasa anual. Te diré cuál atacar primero y cuándo quedas libre.
        </EmptyState>
      ) : (
        <>
          <p className="eyebrow span-all mt-1 px-1">Tus deudas</p>
          {active.length === 0 && (
            <Card className="text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                <CheckCircle width={26} height={26} />
              </div>
              <p className="font-bold">¡Estás libre de deudas!</p>
              <p className="mt-1 text-sm text-muted">Ahora pon ese dinero en tu fondo de emergencia (pestaña Plan).</p>
            </Card>
          )}
          {sorted.map((d) => (
            <DebtCard key={d.id} debt={d} onPay={() => setSheet({ type: 'pay', debt: d })} onEdit={() => setSheet({ type: 'edit', debt: d })} />
          ))}
        </>
      )}

      {sheet?.type === 'new' && (
        <Sheet title="Nueva deuda" onClose={() => setSheet(null)}>
          <DebtForm onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.type === 'edit' && (
        <Sheet title="Editar deuda" onClose={() => setSheet(null)}>
          <DebtForm key={sheet.debt.id} debt={sheet.debt} onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.type === 'pay' && (
        <Sheet title={`Pago a ${sheet.debt.creditor}`} onClose={() => setSheet(null)}>
          <PaymentForm key={sheet.debt.id} debt={sheet.debt} onDone={() => setSheet(null)} />
        </Sheet>
      )}
    </div>
  )
}
