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
import { Button, Card, EmptyState, Field, MoneyInput, ProgressBar, SectionTitle, Segmented, Stat } from '../components/ui'
import { showToast, toastError } from '../components/toast'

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
          <p className="truncate font-semibold">{debt.creditor}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cuota {formatMoney(debt.minPaymentCents)} · Tasa {rateText(debt.annualRatePct)}
          </p>
        </div>
        <button type="button" onClick={onEdit} className="-mt-1 -mr-2 rounded-lg px-2 py-1 text-sm font-semibold text-need dark:text-blue-400">
          Editar
        </button>
      </div>
      <p className={`num mt-2 text-3xl font-extrabold ${done ? 'text-green-700 dark:text-green-400' : ''}`}>
        {done ? '¡Pagada! 🎉' : formatMoney(debt.balanceCents)}
      </p>
      <div className="mt-3">
        <ProgressBar ratio={ratio} colorClass="bg-save" />
        <p className="num mt-1 text-xs text-slate-500 dark:text-slate-400">
          Pagado {formatMoney(paid)} de {formatMoney(debt.originalBalanceCents)} ({formatPercent(ratio)})
        </p>
      </div>
      {!done &&
        (r.status === 'ok' ? (
          <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <Stat label="Pagando la cuota" value={`${r.months} ${r.months === 1 ? 'mes' : 'meses'}`} />
            <Stat label="Interés total" value={formatMoney(r.totalInterestCents)} />
            <p className="col-span-2 -mt-1 text-xs text-slate-500 dark:text-slate-400">
              Terminas en {monthLabel(addMonths(currentMonthKey(), r.months))} si solo pagas la cuota.
            </p>
          </div>
        ) : (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-500/10 dark:text-red-200">
            {neverReasonText(r)}
          </p>
        ))}
      <div className="mt-3 flex gap-2">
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
        <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between py-2">
              <span>{shortDate(p.date)}</span>
              <span className="flex items-center gap-3">
                <span className="num font-semibold">{formatMoney(p.amountCents)}</span>
                <button
                  type="button"
                  className="text-xs font-semibold text-red-600 dark:text-red-400"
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
    <div className={`rounded-xl p-3 ${highlight ? 'bg-green-50 ring-2 ring-green-600 dark:bg-green-500/10' : 'bg-slate-50 dark:bg-slate-800/60'}`}>
      <p className="text-xs font-bold text-slate-600 uppercase dark:text-slate-300">{title}</p>
      {feasible ? (
        <>
          <p className="mt-1 text-sm font-bold capitalize">{monthLabel(addMonths(currentMonthKey(), months))}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{months} meses</p>
          <p className="num mt-2 text-xs text-slate-500 dark:text-slate-400">Interés</p>
          <p className="num text-sm font-semibold">{formatMoney(interest)}</p>
          {savings !== null && savings > 0 && <p className="num mt-1 text-xs font-semibold text-green-700 dark:text-green-400">Ahorras {formatMoney(savings)}</p>}
        </>
      ) : (
        <p className="mt-1 text-sm font-semibold text-red-600 dark:text-red-400">No terminas nunca</p>
      )}
    </div>
  )
}

function PayoffOrder({ result }: { result: StrategyResult }) {
  return (
    <ol className="space-y-2">
      {result.payoffs.map((p, i) => (
        <li key={String(p.id)} className="flex items-center gap-3 text-sm">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
            {i + 1}
          </span>
          <span className="flex-1">{p.creditor}</span>
          <span className="text-slate-500 capitalize dark:text-slate-400">{monthLabel(addMonths(currentMonthKey(), p.month))}</span>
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

      <div className="mt-4 rounded-xl bg-green-50 p-3.5 text-sm text-green-900 dark:bg-green-500/10 dark:text-green-100">
        <p className="font-bold">Recomendación: {STRATEGY_LABEL[c.recommended]}</p>
        <p className="mt-1">{c.reason}</p>
      </div>

      {problems.length > 0 && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">
          ⛔ La cuota de {problems.map((p) => p.creditor).join(', ')} no cubre ni el interés del mes: esa deuda crece sola. Atácala o negocia la cuota.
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
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {view === 'avalanche' ? 'Primero la tasa más alta: pagas menos interés.' : 'Primero el saldo más chico: ganas impulso rápido.'}
          </p>
        </div>
      )}
      {target && (
        <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-sm dark:bg-slate-800/60">
          <p className="font-bold">🎯 Ataca primero: {target.debt.creditor}</p>
          <p className="mt-1 text-slate-600 dark:text-slate-300">{target.reason}</p>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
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
  const debts = useLiveQuery(() => db.debts.toArray(), [])
  const [sheet, setSheet] = useState<{ type: 'new' } | { type: 'edit' | 'pay'; debt: Debt } | null>(null)
  if (!debts) return null
  const active = debts.filter((d) => d.balanceCents > 0)
  const total = active.reduce((a, d) => a + d.balanceCents, 0)
  const minTotal = active.reduce((a, d) => a + d.minPaymentCents, 0)
  const sorted = [...debts].sort((a, b) => (a.balanceCents > 0 ? 0 : 1) - (b.balanceCents > 0 ? 0 : 1) || b.annualRatePct - a.annualRatePct)

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between pt-2">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Total que debes</p>
          <p className="num text-4xl font-extrabold">{formatMoney(total)}</p>
          {active.length > 0 && <p className="num text-sm text-slate-500 dark:text-slate-400">Cuotas mínimas: {formatMoney(minTotal)} al mes</p>}
        </div>
        <Button onClick={() => setSheet({ type: 'new' })}>+ Deuda</Button>
      </div>

      {debts.length === 0 ? (
        <EmptyState title="Todavía no registras deudas">
          Agrega cada deuda con su saldo, cuota mínima y tasa anual. Te diré cuál atacar primero y cuándo quedas libre.
        </EmptyState>
      ) : (
        <>
          {active.length > 0 && <Simulator key={settings.debtExtraCents} debts={debts} settings={settings} />}
          {active.length === 0 && (
            <Card className="text-center">
              <p className="text-2xl">🎉</p>
              <p className="font-bold">¡Estás libre de deudas!</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Ahora pon ese dinero en tu fondo de emergencia (pestaña Plan).</p>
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
