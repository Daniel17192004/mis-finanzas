import { useState, type FormEvent, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Deduction, type Settings } from '../db/schema'
import { completeOnboarding, type DebtInputForm } from '../db/actions'
import { ensureMonth } from '../db/recurring'
import { buildAdvisorInput } from '../hooks/advisor'
import { diagnose, GOAL_LABEL, iessContributionCents, type IncomeType, type MainGoal } from '../lib/advisor'
import { computeNetIncome } from '../lib/income'
import { centsToInput, formatMoney, parseMoney } from '../lib/money'
import { currentMonthKey } from '../lib/months'
import { CATEGORY_SINGULAR, type Category } from '../lib/types'
import { validateAmount, validateRate, validateText } from '../lib/validation'
import { AdvisorReport } from '../components/Advisor'
import { CAT_STYLE, categoryOptions } from '../components/catStyle'
import { ChevronLeft, LogoMark } from '../components/icons'
import { Button, Field, LinkButton, MoneyInput, Segmented, TextInput } from '../components/ui'
import { toastError } from '../components/toast'

type NewRecurring = { concept: string; amountCents: number; category: Category; day: number }
const STEPS = ['bienvenida', 'ingreso', 'gastos', 'deudas', 'situacion', 'diagnostico'] as const
const QUICK_EXPENSES: { concept: string; category: Category }[] = [
  { concept: 'Arriendo', category: 'necesidad' },
  { concept: 'Luz', category: 'necesidad' },
  { concept: 'Agua', category: 'necesidad' },
  { concept: 'Internet', category: 'necesidad' },
  { concept: 'Plan celular', category: 'necesidad' },
  { concept: 'Transporte', category: 'necesidad' },
  { concept: 'Comida', category: 'necesidad' },
  { concept: 'Suscripciones', category: 'gusto' },
  { concept: 'Gimnasio', category: 'gusto' },
]
const isIess = (d: Deduction) => /iess/i.test(d.label)

/** Cuestionario de bienvenida: el asesor pregunta lo básico y arma un diagnóstico. */
export function Onboarding({ settings, onFinish }: { settings: Settings; onFinish?: () => void }) {
  const existing = useLiveQuery(async () => ({ recurring: (await db.recurring.toArray()).filter((r) => r.active), debts: await db.debts.toArray() }), [])
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)

  // Respuestas (si ya usabas la app, se precargan con tus datos)
  const [name, setName] = useState(settings.profile?.name ?? '')
  const [incomeType, setIncomeType] = useState<IncomeType>(settings.profile?.incomeType ?? 'fijo')
  const [gross, setGross] = useState(settings.income.grossCents > 0 ? centsToInput(settings.income.grossCents) : '')
  const prevIess = settings.income.deductions.find(isIess)
  const otherDeductions = settings.income.deductions.filter((d) => !isIess(d))
  const [hasIess, setHasIess] = useState(settings.income.grossCents === 0 || !!prevIess)
  const [iess, setIess] = useState(prevIess ? centsToInput(prevIess.amountCents) : '')
  const [iessTouched, setIessTouched] = useState(!!prevIess)
  const [recurring, setRecurring] = useState<NewRecurring[]>([])
  const [debts, setDebts] = useState<DebtInputForm[]>([])
  const [saved, setSaved] = useState(settings.emergencySavedCents > 0 ? centsToInput(settings.emergencySavedCents) : '')
  const [dependents, setDependents] = useState(String(Math.min(settings.profile?.dependents ?? 0, 3)))
  const [goal, setGoal] = useState<MainGoal>(settings.profile?.goal ?? 'deudas')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const grossCents = parseMoney(gross) ?? 0
  const iessCents = hasIess ? (iessTouched ? (parseMoney(iess) ?? 0) : iessContributionCents(grossCents)) : 0
  const deductions: Deduction[] = [...otherDeductions, ...(hasIess && iessCents > 0 ? [{ label: 'IESS', amountCents: iessCents }] : [])]
  const net = computeNetIncome(grossCents, deductions).netCents

  const diagnosis = existing
    ? diagnose(
      buildAdvisorInput(
        {
          income: { grossCents, deductions },
          emergencySavedCents: parseMoney(saved) ?? 0,
          profile: { name, dependents: Number(dependents), incomeType, goal },
        },
        [...existing.recurring, ...recurring.map((r) => ({ ...r, active: true }))],
        [...existing.debts, ...debts],
      ),
    )
    : undefined

  if (!existing) return null
  const id = STEPS[step]

  function next() {
    const e: Record<string, string> = {}
    if (id === 'ingreso') {
      const g = validateAmount(gross, { label: 'Tu ingreso mensual' })
      if (!g.ok) e.gross = g.error
      if (hasIess && iessTouched) {
        const i = validateAmount(iess, { label: 'El aporte al IESS', allowZero: true })
        if (!i.ok) e.iess = i.error
        else if (g.ok && i.value >= g.value) e.iess = 'El aporte no puede ser mayor o igual a tu ingreso.'
      }
    }
    if (id === 'situacion') {
      const s = saved.trim() === '' ? null : validateAmount(saved, { label: 'Lo ahorrado', allowZero: true })
      if (s && !s.ok) e.saved = s.error
    }
    setErrors(e)
    if (Object.keys(e).length > 0) return
    setStep((s) => s + 1)
    window.scrollTo({ top: 0 })
  }

  async function finish() {
    if (!diagnosis) return
    setBusy(true)
    try {
      const month = currentMonthKey()
      await ensureMonth(db, month)
      await completeOnboarding(
        db,
        {
          profile: { name: name.trim().slice(0, 40), dependents: Number(dependents), incomeType, goal },
          income: { grossCents, deductions },
          recurring,
          debts,
          emergencySavedCents: parseMoney(saved) ?? 0,
          settingsPatch: {
            emergencyMonths: diagnosis.recommendedEmergencyMonths,
            emergencyMonthlyCents: diagnosis.suggestedSavingCents,
            debtExtraCents: diagnosis.suggestedDebtExtraCents,
          },
        },
        month,
      )
      onFinish?.()
    } catch (err) {
      toastError(err)
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pt-safe pb-[max(env(safe-area-inset-bottom),1.25rem)]">
      {step > 0 && (
        <div className="flex items-center gap-3 pt-4">
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            aria-label="Atrás"
            className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-ink-2 active:bg-subtle"
          >
            <ChevronLeft width={22} height={22} />
          </button>
          <div className="flex flex-1 gap-1.5" aria-label={`Paso ${step} de ${STEPS.length - 1}`}>
            {STEPS.slice(1).map((s, i) => (
              <span key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${i < step ? 'bg-accent' : 'bg-line'}`} />
            ))}
          </div>
        </div>
      )}

      <div key={id} className="animate-rise flex-1 pt-6">
        {id === 'bienvenida' && (
          <div className="flex min-h-[70dvh] flex-col justify-center">
            <LogoMark width={64} height={64} className="rounded-2xl shadow-xl" />
            <h1 className="mt-6 text-[32px] leading-tight font-extrabold tracking-tight">Hola, soy tu asesor financiero</h1>
            <p className="mt-3 text-[17px] leading-relaxed text-ink-2">
              Te haré unas preguntas rápidas (2 minutos) para conocer tu situación y armarte un plan paso a paso.
            </p>
            <div className="mt-8">
              <Field label="¿Cómo te llamas?" hint="Opcional. Solo para saludarte.">
                <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" maxLength={40} autoComplete="given-name" />
              </Field>
            </div>
          </div>
        )}

        {id === 'ingreso' && (
          <Question title="¿Cuánto ganas al mes?" subtitle="Tu sueldo o ingreso mensual antes de descuentos.">
            <Segmented
              ariaLabel="Tipo de ingreso"
              value={incomeType}
              onChange={setIncomeType}
              options={[
                { value: 'fijo', label: 'Sueldo fijo' },
                { value: 'variable', label: 'Varía cada mes' },
              ]}
            />
            <Field label={incomeType === 'fijo' ? 'Sueldo mensual (bruto)' : 'Ingreso promedio al mes'} error={errors.gross}>
              <MoneyInput value={gross} onChange={(e) => setGross(e.target.value)} invalid={!!errors.gross} autoFocus />
            </Field>
            <label className="flex items-center gap-3 rounded-2xl bg-subtle p-4 text-[15px] font-semibold">
              <input type="checkbox" checked={hasIess} onChange={(e) => setHasIess(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
              Estoy afiliado al IESS
            </label>
            {hasIess && (
              <Field label="Aporte personal al IESS" error={errors.iess} hint="Calculado con el 9,45 %. Cámbialo si tu rol de pagos dice otro valor.">
                <MoneyInput
                  value={iessTouched ? iess : grossCents > 0 ? centsToInput(iessCents) : ''}
                  onChange={(e) => {
                    setIessTouched(true)
                    setIess(e.target.value)
                  }}
                  invalid={!!errors.iess}
                />
              </Field>
            )}
            {otherDeductions.length > 0 && (
              <p className="text-sm text-muted">Se mantienen tus otros descuentos: {otherDeductions.map((d) => `${d.label} ${formatMoney(d.amountCents)}`).join(', ')}.</p>
            )}
            {grossCents > 0 && (
              <div className="flex items-center justify-between rounded-2xl bg-accent-soft px-4 py-3.5 text-accent-ink">
                <span className="text-sm font-semibold">Recibes en mano</span>
                <span className="num text-xl font-extrabold">{formatMoney(net)}</span>
              </div>
            )}
          </Question>
        )}

        {id === 'gastos' && (
          <Question title="¿Qué pagas todos los meses?" subtitle="Arriendo, servicios, transporte, suscripciones… Se registrarán solos cada mes.">
            <ItemList
              items={[
                ...existing.recurring.map((r) => ({ key: `e${r.id}`, title: r.concept, sub: CATEGORY_SINGULAR[r.category], amount: r.amountCents, bar: CAT_STYLE[r.category].bar })),
                ...recurring.map((r, i) => ({
                  key: `n${i}`,
                  title: r.concept,
                  sub: CATEGORY_SINGULAR[r.category],
                  amount: r.amountCents,
                  bar: CAT_STYLE[r.category].bar,
                  onRemove: () => setRecurring((l) => l.filter((_, j) => j !== i)),
                })),
              ]}
              empty="Todavía no agregas gastos fijos."
            />
            <RecurringMini onAdd={(r) => setRecurring((l) => [...l, r])} />
          </Question>
        )}

        {id === 'deudas' && (
          <Question title="¿Tienes deudas?" subtitle="Tarjetas, préstamos, créditos en almacenes o a personas. Te diré cuál pagar primero.">
            <ItemList
              items={[
                ...existing.debts.map((d) => ({ key: `e${d.id}`, title: d.creditor, sub: `Cuota ${formatMoney(d.minPaymentCents)} · ${String(d.annualRatePct).replace('.', ',')} %`, amount: d.balanceCents, bar: 'bg-wine' })),
                ...debts.map((d, i) => ({
                  key: `n${i}`,
                  title: d.creditor,
                  sub: `Cuota ${formatMoney(d.minPaymentCents)} · ${String(d.annualRatePct).replace('.', ',')} %`,
                  amount: d.balanceCents,
                  bar: 'bg-wine',
                  onRemove: () => setDebts((l) => l.filter((_, j) => j !== i)),
                })),
              ]}
              empty="Sin deudas registradas. Si no tienes, sigue al siguiente paso."
            />
            <DebtMini onAdd={(d) => setDebts((l) => [...l, d])} />
          </Question>
        )}

        {id === 'situacion' && (
          <Question title="Un poco más sobre ti" subtitle="Con esto ajusto tu fondo de emergencia y tus prioridades.">
            <Field label="¿Cuánto tienes ahorrado hoy?" error={errors.saved} hint="Dinero que podrías usar en una emergencia. Si no tienes, déjalo vacío.">
              <MoneyInput value={saved} onChange={(e) => setSaved(e.target.value)} invalid={!!errors.saved} />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-ink-2">¿Cuántas personas dependen de tu dinero?</p>
              <Segmented
                ariaLabel="Personas que dependen de ti"
                value={dependents}
                onChange={setDependents}
                options={[
                  { value: '0', label: 'Nadie' },
                  { value: '1', label: '1' },
                  { value: '2', label: '2' },
                  { value: '3', label: '3 o más' },
                ]}
              />
            </div>
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-ink-2">¿Qué es lo más importante para ti ahora?</p>
              <div role="radiogroup" aria-label="Meta principal" className="space-y-2">
                {(Object.keys(GOAL_LABEL) as MainGoal[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={goal === g}
                    onClick={() => setGoal(g)}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-[15px] font-semibold ring-1 transition active:scale-[0.99] ${
                      goal === g ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink-2 ring-line'
                    }`}
                  >
                    <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${goal === g ? 'border-on-primary bg-accent' : 'border-line'}`} />
                    {GOAL_LABEL[g]}
                  </button>
                ))}
              </div>
            </div>
          </Question>
        )}

        {id === 'diagnostico' && diagnosis && (
          <div>
            <p className="text-sm font-semibold text-muted">{name.trim() ? `${name.trim()}, este` : 'Este'} es tu diagnóstico</p>
            <h1 className="mb-5 text-[28px] leading-tight font-extrabold tracking-tight">Tu plan financiero</h1>
            <AdvisorReport d={diagnosis} />
            <p className="mt-4 text-xs text-muted">Puedes volver a ver este plan en Inicio → Tu asesor, y se actualiza solo con tus datos.</p>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 -mx-5 mt-6 bg-gradient-to-t from-bg via-bg to-bg/0 px-5 pt-4 pb-1">
        {id === 'diagnostico' ? (
          <Button className="w-full" variant="accent" onClick={finish} disabled={busy}>
            {busy ? 'Guardando…' : 'Empezar a usar mi app'}
          </Button>
        ) : (
          <Button className="w-full" onClick={next}>
            {id === 'bienvenida' ? 'Empezar' : id === 'deudas' && existing.debts.length + debts.length === 0 ? 'No tengo deudas' : 'Continuar'}
          </Button>
        )}
      </div>
    </main>
  )
}

function Question({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div>
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>
      <div className="mt-6 space-y-4">{children}</div>
    </div>
  )
}

function ItemList({
  items,
  empty,
}: {
  items: { key: string; title: string; sub: string; amount: number; bar: string; onRemove?: () => void }[]
  empty: string
}) {
  if (items.length === 0) return <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">{empty}</p>
  const total = items.reduce((a, i) => a + i.amount, 0)
  return (
    <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.key} className="flex items-center gap-3 px-4 py-3">
            <span className={`h-9 w-1 shrink-0 rounded-full ${i.bar}`} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{i.title}</span>
              <span className="block truncate text-xs text-muted">{i.sub}</span>
            </span>
            <span className="num font-bold">{formatMoney(i.amount)}</span>
            {i.onRemove && (
              <button type="button" onClick={i.onRemove} aria-label={`Quitar ${i.title}`} className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-lg text-muted active:bg-subtle">
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="num flex justify-between bg-subtle px-4 py-2.5 text-sm font-bold">
        <span>Total al mes</span>
        <span>{formatMoney(total)}</span>
      </div>
    </div>
  )
}

function RecurringMini({ onAdd }: { onAdd: (r: NewRecurring) => void }) {
  const [concept, setConcept] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<Category>('necesidad')
  const [errors, setErrors] = useState<{ concept?: string; amount?: string }>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const c = validateText(concept, 'El concepto')
    const a = validateAmount(amount)
    setErrors({ concept: c.ok ? undefined : c.error, amount: a.ok ? undefined : a.error })
    if (!c.ok || !a.ok) return
    onAdd({ concept: c.value, amountCents: a.value, category, day: 1 })
    setConcept('')
    setAmount('')
    setCategory('necesidad')
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-2xl bg-subtle p-4">
      <p className="text-sm font-bold">Agregar gasto fijo</p>
      <div className="-mx-1 flex flex-wrap gap-1.5">
        {QUICK_EXPENSES.map((q) => (
          <button
            key={q.concept}
            type="button"
            onClick={() => {
              setConcept(q.concept)
              setCategory(q.category)
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 active:scale-95 ${concept === q.concept ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink-2 ring-line'}`}
          >
            {q.concept}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_8.5rem] gap-2">
        <Field label="Concepto" error={errors.concept}>
          <TextInput value={concept} onChange={(e) => setConcept(e.target.value)} invalid={!!errors.concept} placeholder="Ej.: arriendo" maxLength={60} />
        </Field>
        <Field label="Monto al mes" error={errors.amount}>
          <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} />
        </Field>
      </div>
      <Segmented ariaLabel="Categoría" value={category} options={categoryOptions} onChange={setCategory} />
      <Button type="submit" variant="secondary" className="w-full bg-surface">
        + Agregar
      </Button>
    </form>
  )
}

function DebtMini({ onAdd }: { onAdd: (d: DebtInputForm) => void }) {
  const [creditor, setCreditor] = useState('')
  const [balance, setBalance] = useState('')
  const [payment, setPayment] = useState('')
  const [rate, setRate] = useState('')
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [open, setOpen] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    const c = validateText(creditor, 'El nombre de la deuda')
    const b = validateAmount(balance, { label: 'El saldo' })
    const p = validateAmount(payment, { label: 'La cuota' })
    const r = validateRate(rate)
    const next = {
      creditor: c.ok ? undefined : c.error,
      balance: b.ok ? undefined : b.error,
      payment: p.ok ? undefined : p.error,
      rate: r.ok ? undefined : r.error,
    }
    setErrors(next)
    if (!c.ok || !b.ok || !p.ok || !r.ok) return
    onAdd({ creditor: c.value, balanceCents: b.value, minPaymentCents: p.value, annualRatePct: r.value })
    setCreditor('')
    setBalance('')
    setPayment('')
    setRate('')
    setOpen(false)
  }

  if (!open) {
    return (
      <LinkButton onClick={() => setOpen(true)} className="w-full rounded-2xl bg-subtle py-3.5">
        + Agregar una deuda
      </LinkButton>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-2xl bg-subtle p-4">
      <Field label="¿A quién le debes?" error={errors.creditor}>
        <TextInput value={creditor} onChange={(e) => setCreditor(e.target.value)} invalid={!!errors.creditor} placeholder="Ej.: tarjeta de crédito" maxLength={60} autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Cuánto debes" error={errors.balance}>
          <MoneyInput value={balance} onChange={(e) => setBalance(e.target.value)} invalid={!!errors.balance} />
        </Field>
        <Field label="Cuota mensual" error={errors.payment}>
          <MoneyInput value={payment} onChange={(e) => setPayment(e.target.value)} invalid={!!errors.payment} />
        </Field>
      </div>
      <Field label="Tasa de interés anual (%)" error={errors.rate} hint="Está en tu estado de cuenta. Si no cobra interés, escribe 0.">
        <TextInput inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} invalid={!!errors.rate} placeholder="Ej.: 16,5" />
      </Field>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
        <Button type="submit" variant="secondary" className="flex-1 bg-surface">
          Agregar deuda
        </Button>
      </div>
    </form>
  )
}
