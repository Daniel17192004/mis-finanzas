import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Deduction, type Settings } from '../db/schema'
import { addExtraIncome, addFundMovement, deleteExtraIncome, updateIncome, updateRule, updateSettings } from '../db/actions'
import { allocateByPercent, validateRule } from '../lib/budget'
import { emergencyProgress, emergencyTargetCents, essentialMonthlyCents } from '../lib/emergency'
import { computeNetIncome } from '../lib/income'
import { centsToInput, formatMoney, formatPercent } from '../lib/money'
import { currentMonthKey, lastNMonths, monthLabel, prevMonth, shortDate, todayISO } from '../lib/months'
import { CATEGORIES, CATEGORY_LABEL, DEFAULT_RULE, type BudgetRule } from '../lib/types'
import { validateAmount, validateDate, validateInteger, validateText } from '../lib/validation'
import { CAT_STYLE } from '../components/catStyle'
import { Sheet } from '../components/Sheet'
import { Goals } from '../components/Goals'
import { InvestAgentScreen, InvestMenuRow } from '../components/InvestAgent'
import { SriExpenses, SriMenuRow } from '../components/SriExpenses'
import { MenuGroup, MenuRow, SubPage } from '../components/nav'
import { useNav } from '../components/navContext'
import { IncomeIcon, PiggyIcon, ShieldIcon, SlidersIcon } from '../components/icons'
import { useDiagnosis } from '../hooks/advisor'
import { Button, Card, Field, MoneyInput, PageHeader, ProgressBar, SectionTitle, Stat, TextInput } from '../components/ui'
import { showToast, toastError } from '../components/toast'

// ---------------- Ingresos ----------------

function IncomeEditor({ settings, month }: { settings: Settings; month: string }) {
  const monthIncome = useLiveQuery(() => db.monthIncomes.get(month), [month])
  const source = monthIncome ?? settings.income
  const [gross, setGross] = useState(centsToInput(source.grossCents))
  const [deductions, setDeductions] = useState(source.deductions.map((d) => ({ label: d.label, amount: centsToInput(d.amountCents) })))
  const [errors, setErrors] = useState<Record<string, string>>({})

  const parsedGross = validateAmount(gross, { label: 'El sueldo bruto', allowZero: true })
  const parsedDeds = deductions.map((d) => validateAmount(d.amount, { label: 'El descuento', allowZero: true }))
  const preview = computeNetIncome(
    parsedGross.ok ? parsedGross.value : 0,
    parsedDeds.map((p) => ({ amountCents: p.ok ? p.value : 0 })),
  )

  async function save(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!parsedGross.ok) next.gross = parsedGross.error
    const clean: Deduction[] = []
    deductions.forEach((d, i) => {
      const l = validateText(d.label, 'El nombre del descuento', 30)
      const a = parsedDeds[i]
      if (!l.ok) next[`l${i}`] = l.error
      if (!a.ok) next[`a${i}`] = a.error
      if (l.ok && a.ok) clean.push({ label: l.value, amountCents: a.value })
    })
    if (parsedGross.ok && preview.netCents < 0) next.gross = 'Los descuentos no pueden ser mayores que el sueldo.'
    setErrors(next)
    if (Object.keys(next).length > 0 || !parsedGross.ok) return
    try {
      await updateIncome(db, { grossCents: parsedGross.value, deductions: clean }, month)
      showToast('Ingreso actualizado')
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={save} className="space-y-3" noValidate>
      <Field label="Sueldo bruto mensual" error={errors.gross}>
        <MoneyInput value={gross} onChange={(e) => setGross(e.target.value)} invalid={!!errors.gross} />
      </Field>
      <p className="text-sm font-medium text-ink-2">Descuentos</p>
      {deductions.map((d, i) => (
        <div key={i} className="grid grid-cols-[1fr_7.5rem_auto] items-start gap-2">
          <Field label="Concepto" error={errors[`l${i}`]}>
            <TextInput
              value={d.label}
              onChange={(e) => setDeductions(deductions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              invalid={!!errors[`l${i}`]}
              maxLength={30}
            />
          </Field>
          <Field label="Monto" error={errors[`a${i}`]}>
            <MoneyInput
              value={d.amount}
              onChange={(e) => setDeductions(deductions.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
              invalid={!!errors[`a${i}`]}
            />
          </Field>
          <button
            type="button"
            aria-label={`Quitar ${d.label || 'descuento'}`}
            onClick={() => setDeductions(deductions.filter((_, j) => j !== i))}
            className="mt-7 flex h-11 w-11 items-center justify-center rounded-2xl text-xl text-faint active:bg-subtle"
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => setDeductions([...deductions, { label: '', amount: '' }])} className="text-sm font-semibold text-accent">
        + Agregar descuento
      </button>
      <div className="flex items-center justify-between rounded-2xl bg-subtle p-3">
        <span className="text-sm">Neto (sin extras)</span>
        <span className="num text-xl font-bold">{formatMoney(preview.netCents)}</span>
      </div>
      <Button type="submit" className="w-full">
        Guardar ingreso
      </Button>
      <p className="text-xs text-muted">Se aplica a {monthLabel(month)} y a los meses siguientes. Los meses anteriores no cambian.</p>
    </form>
  )
}

function ExtraIncomes({ month }: { month: string }) {
  const extras = useLiveQuery(() => db.extraIncomes.where('month').equals(month).toArray(), [month])
  const [open, setOpen] = useState(false)
  const [concept, setConcept] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})

  async function add(e: FormEvent) {
    e.preventDefault()
    const c = validateText(concept, 'El concepto')
    const a = validateAmount(amount)
    const d = validateDate(date)
    setErrors({ concept: c.ok ? undefined : c.error, amount: a.ok ? undefined : a.error, date: d.ok ? undefined : d.error })
    if (!c.ok || !a.ok || !d.ok) return
    try {
      await addExtraIncome(db, { concept: c.value, amountCents: a.value, date: d.value })
      showToast('Ingreso extra agregado')
      setOpen(false)
      setConcept('')
      setAmount('')
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <div>
      {extras && extras.length > 0 ? (
        <ul className="mb-3 divide-y divide-line">
          {extras.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span>
                {x.concept} <span className="text-muted">· {shortDate(x.date)}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="num font-semibold text-accent">+{formatMoney(x.amountCents)}</span>
                <button
                  type="button"
                  className="text-xs font-semibold text-danger"
                  onClick={async () => {
                    if (!window.confirm(`¿Borrar “${x.concept}”?`)) return
                    await deleteExtraIncome(db, x.id!).catch(toastError)
                  }}
                >
                  Borrar
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-muted">Sin ingresos extra este mes.</p>
      )}
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        + Ingreso extra
      </Button>
      {open && (
        <Sheet title="Ingreso extra" onClose={() => setOpen(false)}>
          <form onSubmit={add} className="space-y-4" noValidate>
            <Field label="Monto" error={errors.amount}>
              <MoneyInput autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} />
            </Field>
            <Field label="Concepto" error={errors.concept}>
              <TextInput value={concept} onChange={(e) => setConcept(e.target.value)} invalid={!!errors.concept} placeholder="Ej.: trabajo extra" maxLength={60} />
            </Field>
            <Field label="Fecha" error={errors.date}>
              <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
            </Field>
            <Button type="submit" className="w-full">
              Agregar
            </Button>
          </form>
        </Sheet>
      )}
    </div>
  )
}

// ---------------- Regla ----------------

function RuleEditor({ settings, netCents }: { settings: Settings; netCents: number }) {
  const [values, setValues] = useState<Record<keyof BudgetRule, string>>({
    necesidad: String(settings.rule.necesidad),
    gusto: String(settings.rule.gusto),
    deuda_ahorro: String(settings.rule.deuda_ahorro),
  })
  const [error, setError] = useState<string>()
  const numeric = Object.fromEntries(CATEGORIES.map((c) => [c, values[c].trim() === '' ? NaN : Number(values[c])])) as BudgetRule
  const sum = CATEGORIES.reduce((a, c) => a + (Number.isFinite(numeric[c]) ? numeric[c] : 0), 0)
  const valid = validateRule(numeric) === null
  const targets = valid ? allocateByPercent(netCents, numeric) : null

  async function save(e: FormEvent) {
    e.preventDefault()
    const err = CATEGORIES.map((c) => (values[c].trim() === '' ? `Completa el porcentaje de ${CATEGORY_LABEL[c].toLowerCase()}.` : null)).find(Boolean) ?? validateRule(numeric)
    setError(err ?? undefined)
    if (err) return
    try {
      await updateRule(db, numeric)
      showToast('Regla actualizada')
    } catch (er) {
      toastError(er)
    }
  }

  return (
    <form onSubmit={save} className="space-y-3" noValidate>
      {CATEGORIES.map((c) => (
        <div key={c} className="grid grid-cols-[1fr_5.5rem_6.5rem] items-center gap-2">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span className={`h-3 w-3 rounded-full ${CAT_STYLE[c].dot}`} />
            {CATEGORY_LABEL[c]}
          </span>
          <div className="relative">
            <TextInput
              inputMode="numeric"
              aria-label={`Porcentaje de ${CATEGORY_LABEL[c]}`}
              value={values[c]}
              onChange={(e) => setValues({ ...values, [c]: e.target.value.replace(/[^\d-]/g, '') })}
              className="num pr-7 text-right"
              maxLength={3}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-faint">%</span>
          </div>
          <span className="num text-right text-sm text-ink-2">{targets ? formatMoney(targets[c]) : '—'}</span>
        </div>
      ))}
      <p className={`num text-sm font-semibold ${sum === 100 ? 'text-accent' : 'text-danger'}`}>
        Suma: {sum} % {sum === 100 ? '✓' : '(debe ser 100 %)'}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          onClick={() =>
            setValues({
              necesidad: String(DEFAULT_RULE.necesidad),
              gusto: String(DEFAULT_RULE.gusto),
              deuda_ahorro: String(DEFAULT_RULE.deuda_ahorro),
            })
          }
        >
          70-20-10
        </Button>
        <Button type="submit" className="flex-1">
          Guardar regla
        </Button>
      </div>
    </form>
  )
}

// ---------------- Fondo de emergencia ----------------

function EmergencyFund({ settings }: { settings: Settings }) {
  const month = currentMonthKey()
  const basis = useLiveQuery(async () => {
    const months = lastNMonths(prevMonth(month), 3)
    const totals = await Promise.all(
      months.map(async (m) => {
        if (m < settings.firstMonth) return 0
        const exp = await db.expenses.where('month').equals(m).toArray()
        return exp.filter((e) => e.category === 'necesidad').reduce((a, e) => a + e.amountCents, 0)
      }),
    )
    const fixed = (await db.recurring.toArray()).filter((r) => r.active && r.category === 'necesidad').reduce((a, r) => a + r.amountCents, 0)
    return { essential: essentialMonthlyCents(totals, fixed), fixed, hasHistory: totals.some((t) => t > 0) }
  }, [month, settings.firstMonth])
  const movements = useLiveQuery(() => db.fundMovements.orderBy('date').reverse().limit(10).toArray(), [])
  const [monthsText, setMonthsText] = useState(String(settings.emergencyMonths))
  const [planText, setPlanText] = useState(centsToInput(settings.emergencyMonthlyCents))
  const [errors, setErrors] = useState<{ months?: string; plan?: string }>({})
  const [sheet, setSheet] = useState<'in' | 'out' | null>(null)

  if (!basis) return null
  const target = emergencyTargetCents(basis.essential, settings.emergencyMonths)
  const p = emergencyProgress(settings.emergencySavedCents, target, settings.emergencyMonthlyCents)

  async function saveConfig(e: FormEvent) {
    e.preventDefault()
    const m = validateInteger(monthsText, 'La cantidad de meses', 1, 24)
    const a = validateAmount(planText, { label: 'El aporte mensual', allowZero: true })
    setErrors({ months: m.ok ? undefined : m.error, plan: a.ok ? undefined : a.error })
    if (!m.ok || !a.ok) return
    try {
      await updateSettings(db, { emergencyMonths: m.value, emergencyMonthlyCents: a.value })
      showToast('Meta del fondo actualizada')
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Ahorrado" value={formatMoney(p.savedCents)} tone={p.done ? 'good' : undefined} />
        <Stat label="Meta" value={formatMoney(target)} />
      </div>
      <div>
        <ProgressBar ratio={p.ratio} colorClass="bg-save" />
        <p className="num mt-1 text-xs text-muted">
          {p.done
            ? '¡Meta cumplida!'
            : `${formatPercent(p.ratio)} · faltan ${formatMoney(p.remainingCents)}${
                p.monthsToGoal !== null ? ` · ${p.monthsToGoal} ${p.monthsToGoal === 1 ? 'mes' : 'meses'} con tu aporte` : ''
              }`}
        </p>
      </div>
      <p className="text-xs text-muted">
        Meta = {settings.emergencyMonths} {settings.emergencyMonths === 1 ? 'mes' : 'meses'} × {formatMoney(basis.essential)} de gastos esenciales
        {basis.hasHistory ? ' (promedio de tus necesidades de los últimos meses).' : ' (tus gastos fijos de necesidad).'}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="accent" onClick={() => setSheet('in')}>
          + Aportar
        </Button>
        <Button variant="secondary" onClick={() => setSheet('out')} disabled={settings.emergencySavedCents <= 0}>
          Retirar
        </Button>
      </div>
      <form onSubmit={saveConfig} className="space-y-3 border-t border-line pt-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Meses de meta" error={errors.months}>
            <TextInput inputMode="numeric" value={monthsText} onChange={(e) => setMonthsText(e.target.value)} invalid={!!errors.months} maxLength={2} />
          </Field>
          <Field label="Aporte mensual planeado" error={errors.plan}>
            <MoneyInput value={planText} onChange={(e) => setPlanText(e.target.value)} invalid={!!errors.plan} />
          </Field>
        </div>
        <Button type="submit" variant="secondary" className="w-full">
          Guardar meta
        </Button>
      </form>
      {movements && movements.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {movements.map((m) => (
            <li key={m.id} className="flex justify-between py-2">
              <span>
                {shortDate(m.date)} · {m.amountCents > 0 ? 'Aporte' : 'Retiro'}
              </span>
              <span className={`num font-semibold ${m.amountCents > 0 ? 'text-accent' : 'text-danger'}`}>
                {m.amountCents > 0 ? '+' : '−'}
                {formatMoney(Math.abs(m.amountCents))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {sheet && (
        <Sheet title={sheet === 'in' ? 'Aportar al fondo' : 'Retirar del fondo'} onClose={() => setSheet(null)}>
          <FundForm kind={sheet} available={settings.emergencySavedCents} onDone={() => setSheet(null)} />
        </Sheet>
      )}
    </div>
  )
}

function FundForm({ kind, available, onDone }: { kind: 'in' | 'out'; available: number; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({})
  async function submit(e: FormEvent) {
    e.preventDefault()
    const a = validateAmount(amount)
    const d = validateDate(date)
    let amountError = a.ok ? undefined : a.error
    if (a.ok && kind === 'out' && a.value > available) amountError = `Solo tienes ${formatMoney(available)} en el fondo.`
    setErrors({ amount: amountError, date: d.ok ? undefined : d.error })
    if (!a.ok || !d.ok || amountError) return
    try {
      await addFundMovement(db, kind === 'in' ? a.value : -a.value, d.value)
      showToast(kind === 'in' ? 'Aporte registrado' : 'Retiro registrado')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {kind === 'in' && <p className="text-sm text-ink-2">El aporte también se registra como gasto en “Deudas y ahorro”.</p>}
      <Field label="Monto" error={errors.amount}>
        <MoneyInput autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} className="text-2xl font-bold" />
      </Field>
      <Field label="Fecha" error={errors.date}>
        <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
      </Field>
      <Button type="submit" className="w-full">
        {kind === 'in' ? 'Aportar' : 'Retirar'}
      </Button>
    </form>
  )
}

// ---------------- Página ----------------

export function Plan({ settings }: { settings: Settings }) {
  const nav = useNav()
  const month = currentMonthKey()
  const net = useLiveQuery(async () => {
    const [inc, extras] = await Promise.all([db.monthIncomes.get(month), db.extraIncomes.where('month').equals(month).toArray()])
    const base = inc ?? settings.income
    return computeNetIncome(base.grossCents, base.deductions, extras)
  }, [month, settings.income])
  const goals = useLiveQuery(() => db.goals.toArray(), [])
  const diagnosis = useDiagnosis(settings)

  switch (nav.sub) {
    case 'ingresos':
      return (
        <SubPage title="Ingresos" subtitle={`Tu sueldo, descuentos y extras de ${monthLabel(month)}.`}>
          {net && (
            <div className="hero-glow rounded-[22px] p-5 text-hero-ink">
              <p className="text-[13px] font-semibold text-hero-muted">Neto del mes</p>
              <p className="num mt-1 text-[34px] leading-none font-extrabold tracking-tight">{formatMoney(net.netCents)}</p>
              <p className="num mt-2 text-xs text-hero-muted">
                Bruto {formatMoney(net.grossCents)} − descuentos {formatMoney(net.deductionsCents)}
                {net.extrasCents > 0 ? ` + extras ${formatMoney(net.extrasCents)}` : ''}
              </p>
            </div>
          )}
          <Card>
            <SectionTitle>Sueldo y descuentos</SectionTitle>
            <IncomeEditor key={`${month}-${settings.income.grossCents}`} settings={settings} month={month} />
          </Card>
          <Card>
            <SectionTitle subtitle="Bonos, ventas, trabajos extra: suman solo a este mes.">Ingresos extra</SectionTitle>
            <ExtraIncomes month={month} />
          </Card>
        </SubPage>
      )
    case 'presupuesto':
      return (
        <SubPage title="Presupuesto" subtitle="Cómo repartes tu neto. Por defecto: 70 % necesidades, 20 % gustos y 10 % deudas y ahorro.">
          <Card>
            <RuleEditor key={JSON.stringify(settings.rule)} settings={settings} netCents={net?.netCents ?? 0} />
          </Card>
        </SubPage>
      )
    case 'fondo':
      return (
        <SubPage title="Fondo de emergencia" subtitle="Tu colchón para imprevistos: de 3 a 6 meses de gastos esenciales.">
          <Card>
            <EmergencyFund key={`${settings.emergencyMonths}-${settings.emergencyMonthlyCents}`} settings={settings} />
          </Card>
        </SubPage>
      )
    case 'metas':
      return (
        <SubPage title="Metas de ahorro" subtitle="Viajes, carro, estudios: ahorra con un objetivo y una fecha.">
          <Card>
            <Goals />
          </Card>
        </SubPage>
      )
    case 'invertir':
      return <InvestAgentScreen settings={settings} />
    case 'sri':
      return (
        <SubPage title="Gastos personales" subtitle="Tus facturas del año para el SRI y cuánto te rebajan del Impuesto a la Renta.">
          <SriExpenses settings={settings} />
        </SubPage>
      )
  }

  const rule = settings.rule
  const fund = diagnosis ? Math.min(1, diagnosis.emergencyCoverageMonths / Math.max(1, diagnosis.recommendedEmergencyMonths)) : null
  const goalsSaved = goals?.reduce((a, g) => a + g.savedCents, 0) ?? 0
  return (
    <div className="page">
      <PageHeader title="Mi plan" subtitle="Ingresos, presupuesto y metas" />

      {net && (
        <button type="button" onClick={() => nav.open('ingresos')} className="hero-glow animate-rise span-all block w-full rounded-[24px] p-5 text-left text-hero-ink transition active:scale-[0.99]">
          <p className="text-[13px] font-semibold text-hero-muted">Tu ingreso neto de {monthLabel(month)}</p>
          <p className="num mt-1.5 text-[36px] leading-none font-extrabold tracking-tight">{formatMoney(net.netCents)}</p>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3.5">
            {CATEGORIES.map((c) => (
              <div key={c}>
                <p className="truncate text-[11px] font-semibold text-hero-muted">{CATEGORY_LABEL[c]}</p>
                <p className="num mt-0.5 text-[15px] font-extrabold">{formatMoney(Math.round((net.netCents * rule[c]) / 100))}</p>
              </div>
            ))}
          </div>
        </button>
      )}

      <MenuGroup title="Tu dinero">
        <MenuRow icon={IncomeIcon} tone="olive" title="Ingresos" detail="Sueldo, descuentos y extras" value={net ? formatMoney(net.netCents) : undefined} onClick={() => nav.open('ingresos')} />
        <MenuRow
          icon={SlidersIcon}
          tone="sky"
          title="Presupuesto"
          detail="Necesidades, gustos y deudas-ahorro"
          value={`${rule.necesidad}-${rule.gusto}-${rule.deuda_ahorro}`}
          onClick={() => nav.open('presupuesto')}
        />
      </MenuGroup>

      <MenuGroup title="Ahorro e inversión">
        <MenuRow
          icon={ShieldIcon}
          tone="wine"
          title="Fondo de emergencia"
          detail={
            diagnosis
              ? `Cubre ${diagnosis.emergencyCoverageMonths.toFixed(1).replace('.', ',')} de ${diagnosis.recommendedEmergencyMonths} meses`
              : 'Tu colchón para imprevistos'
          }
          value={fund === null ? undefined : formatPercent(fund)}
          valueTone={fund === null ? undefined : fund >= 1 ? 'good' : fund >= 0.5 ? 'warn' : 'bad'}
          onClick={() => nav.open('fondo')}
        />
        <MenuRow
          icon={PiggyIcon}
          tone="olive"
          title="Metas de ahorro"
          detail={goals && goals.length > 0 ? `${goals.length} ${goals.length === 1 ? 'meta' : 'metas'}` : 'Viajes, carro, estudios'}
          value={goals && goals.length > 0 ? formatMoney(goalsSaved) : undefined}
          onClick={() => nav.open('metas')}
        />
        <InvestMenuRow settings={settings} />
      </MenuGroup>

      <MenuGroup title="Impuestos">
        <SriMenuRow settings={settings} onClick={() => nav.open('sri')} />
      </MenuGroup>
    </div>
  )
}
