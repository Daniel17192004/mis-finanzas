import { useCallback, useEffect, useState } from 'react'
import { db, type Settings } from '../db/schema'
import { saveGmailImport, type GmailImportItem } from '../db/actions'
import { connectGmail, fetchBankEmails, gmailConfigured, GmailAuthError, hasGmailToken, type FoundEmail } from '../cloud/gmail'
import { markOwnTransfers, MOVEMENT_LABEL, suggestCategory, suggestConcept, type BankMovement } from '../lib/bankEmails'
import { centsToInput, formatMoney } from '../lib/money'
import { currentMonthKey, monthLabel, shortDate } from '../lib/months'
import { deferDefaults, installmentCost, matchInstallment } from '../lib/installments'
import { COMMON_TERMS, MAX_CONSUMER_RATE_PCT } from '../lib/bankRules'
import { computeNetIncome } from '../lib/income'
import type { Category } from '../lib/types'
import { validateAmount, validateText } from '../lib/validation'
import { Button, MoneyInput, Segmented, TextInput } from './ui'
import { categoryOptions } from './catStyle'
import { MovementDetailView } from './MovementDetailView'
import { showToast, toastError } from './toast'

const PERIODS = [
  { value: '7', label: '7 días' },
  { value: '30', label: '30 días' },
  { value: '60', label: '60 días' },
]
const PERIOD_KEY = 'olivo-gmail-days'

interface Row {
  email: FoundEmail
  selected: boolean
  concept: string
  category: Category
  /** Solo para el rol de pagos: neto recibido. */
  net: string
  /** Compra con tarjeta que se difirió: cuotas e interés anual (texto). */
  defer?: { months: number; rate: string }
  /** Compra diferida ya registrada que parece ser esta misma compra. */
  matched?: string
}

type Phase = { name: 'connect'; error?: string } | { name: 'waiting' } | { name: 'loading'; done: number; total: number } | { name: 'review' } | { name: 'error'; message: string }

/** Revisa los correos del banco y propone gastos e ingresos para agregar. */
export function GmailImport({ settings, onDone }: { settings: Settings; onDone: () => void }) {
  const [days, setDays] = useState(() => localStorage.getItem(PERIOD_KEY) ?? '30')
  const [phase, setPhase] = useState<Phase>(() => (hasGmailToken() ? { name: 'loading', done: 0, total: 0 } : { name: 'connect' }))
  const [rows, setRows] = useState<Row[]>([])
  const [saving, setSaving] = useState(false)

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setPhase({ name: 'loading', done: 0, total: 0 })
    try {
      const skip = new Set((await db.importedEmails.toArray()).map((e) => e.id))
      const since = new Date(Date.now() - Number(days) * 86_400_000)
      const found = await fetchBankEmails(since, skip, (done, total) => setPhase({ name: 'loading', done, total }))
      // Si ya registraste antes un gasto con el mismo concepto, usa su categoría.
      const recent = await db.expenses.orderBy('date').reverse().limit(300).toArray()
      const learned = new Map(recent.map((e) => [e.concept.toLowerCase(), e.category] as const).reverse())
      markOwnTransfers(found.map((f) => f.parsed))
      const installments = await db.installments.toArray()
      const next: Row[] = []
      for (const email of found) {
        const p = email.parsed
        if (p.kind === 'payroll') {
          const mi = await db.monthIncomes.get(p.month)
          const base = mi ?? settings.income
          const net = computeNetIncome(base.grossCents, base.deductions).netCents
          next.push({ email, selected: true, concept: `Sueldo ${monthLabel(p.month)}`, category: 'necesidad', net: net > 0 ? centsToInput(net) : '' })
        } else if (p.kind === 'savings') {
          next.push({ email, selected: true, concept: `Ahorro ${p.name}`.slice(0, 60), category: 'deuda_ahorro', net: '' })
        } else {
          const concept = suggestConcept(p)
          const category = learned.get(concept.toLowerCase()) ?? suggestCategory(p.detail)
          // Si ya está registrada como compra diferida, sus cuotas ya son los gastos: no se suma otra vez.
          const matched = p.direction === 'out' && p.detail.type === 'compra' ? matchInstallment(p, installments)?.concept : undefined
          // Entre tus cuentas o retiros de efectivo: se proponen desmarcados (no son gastos en sí).
          const selected = !p.own && p.detail.type !== 'retiro' && !matched
          next.push({ email, selected, concept, category, net: '', matched })
        }
      }
      setRows(next)
      setPhase({ name: 'review' })
    } catch (e) {
      if (e instanceof GmailAuthError) setPhase({ name: 'connect', error: e.message })
      else setPhase({ name: 'error', message: e instanceof Error ? e.message : 'No se pudieron leer los correos.' })
    }
  }, [days, settings.income])

  useEffect(() => {
    if (!hasGmailToken()) return
    // Solo al abrir: después se recarga con el botón. (El temporizador evita buscar dos veces en modo desarrollo.)
    const t = setTimeout(() => void load(false), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  async function save() {
    const items: GmailImportItem[] = []
    for (const r of rows) {
      const p = r.email.parsed
      const sourceId = r.email.id
      if (!r.selected) {
        items.push({ sourceId, action: 'skip' })
        continue
      }
      if (p.kind === 'payroll') {
        const a = validateAmount(r.net, { label: `El neto de ${monthLabel(p.month)}` })
        if (!a.ok) return toastError(new Error(a.error))
        items.push({ sourceId, action: 'salary', month: p.month, netCents: a.value })
        continue
      }
      const c = validateText(r.concept, 'El concepto')
      if (!c.ok) return toastError(new Error(c.error))
      if (p.kind === 'savings') {
        items.push({ sourceId, action: 'savings', concept: c.value, amountCents: p.amountCents, day: p.day })
        continue
      }
      if (p.direction === 'out' && r.defer) {
        const rate = Number(r.defer.rate.replace(',', '.') || '0')
        if (!Number.isFinite(rate) || rate < 0 || rate > 60) return toastError(new Error(`Revisa el interés de "${c.value}" (0 a 60 %).`))
        const card = [p.detail.bank, p.detail.account ? `*${p.detail.account.replace(/^\*/, '')}` : ''].filter(Boolean).join(' ').slice(0, 40) || undefined
        items.push({
          sourceId,
          action: 'installment',
          currentMonth: currentMonthKey(),
          installment: { concept: c.value, card, category: r.category, totalCents: p.amountCents, months: r.defer.months, ratePct: rate, ...deferDefaults(p.date) },
        })
        continue
      }
      if (p.direction === 'in') {
        items.push({ sourceId, action: 'income', income: { concept: c.value, amountCents: p.amountCents, date: p.date, detail: p.detail } })
      } else {
        items.push({ sourceId, action: 'expense', expense: { concept: c.value, amountCents: p.amountCents, category: r.category, date: p.date, detail: p.detail } })
      }
    }
    setSaving(true)
    try {
      const n = await saveGmailImport(db, items)
      showToast(n === 1 ? '1 movimiento agregado' : `${n} movimientos agregados`)
      onDone()
    } catch (e) {
      toastError(e)
      setSaving(false)
    }
  }

  if (!gmailConfigured) {
    return (
      <div className="space-y-3 text-sm text-ink-2">
        <p>
          Falta un último paso de configuración con Google para poder leer tus correos. Cuando esté listo, aquí aparecerá el botón
          para conectar tu Gmail.
        </p>
      </div>
    )
  }

  const periodPicker = (
    <div>
      <p className="mb-1 text-sm font-medium text-ink-2">Buscar en los últimos</p>
      <Segmented
        ariaLabel="Período"
        value={days}
        options={PERIODS}
        onChange={(v) => {
          setDays(v)
          localStorage.setItem(PERIOD_KEY, v)
        }}
      />
    </div>
  )

  async function connect() {
    setPhase({ name: 'waiting' })
    try {
      await connectGmail()
      await load()
    } catch (e) {
      setPhase({ name: 'connect', error: e instanceof Error ? e.message : 'No se pudo conectar.' })
    }
  }

  if (phase.name === 'waiting') {
    return (
      <div className="space-y-4 py-6 text-center">
        <p className="font-bold">Esperando a Google…</p>
        <p className="text-sm text-muted">Elige tu cuenta y da el permiso en la ventana que se abrió. Luego vuelve aquí.</p>
        <Button variant="secondary" className="w-full" onClick={() => setPhase({ name: 'connect' })}>
          Cancelar
        </Button>
      </div>
    )
  }

  if (phase.name === 'connect') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-ink-2">
          Olivo lee los avisos de tu banco (compras, transferencias) y tu rol de pagos, y te los propone para que los agregues con un
          toque.
        </p>
        <ul className="space-y-1.5 text-sm text-muted">
          <li>• Solo lectura: Olivo no puede enviar ni borrar correos.</li>
          <li>• Los correos se leen en tu teléfono y no se guardan en ningún servidor.</li>
          <li>• Entiende Banco Bolivariano y Banco Guayaquil: compras, transferencias, retiros, ahorro programado y rol de pagos.</li>
        </ul>
        {periodPicker}
        {phase.error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {phase.error}
          </p>
        )}
        <Button className="w-full py-3.5 text-base" onClick={() => void connect()}>
          Conectar Gmail
        </Button>
        <p className="text-xs text-muted">
          Se abre una ventana de Google: elige la cuenta donde te llegan los avisos del banco, toca Continuar y marca el permiso de
          Gmail. Dura 1 hora.
        </p>
      </div>
    )
  }

  if (phase.name === 'loading') {
    return (
      <div className="py-8 text-center">
        <p className="font-bold">Buscando en tus correos…</p>
        {phase.total > 0 && (
          <p className="mt-1 text-sm text-muted">
            {phase.done} de {phase.total}
          </p>
        )}
      </div>
    )
  }

  if (phase.name === 'error') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-danger">{phase.message}</p>
        <Button className="w-full" onClick={() => void load()}>
          Intentar de nuevo
        </Button>
      </div>
    )
  }

  const selected = rows.filter((r) => r.selected).length
  return (
    <div className="space-y-4">
      {periodPicker}
      <Button variant="secondary" className="w-full" onClick={() => void load()}>
        Buscar de nuevo
      </Button>

      {rows.length === 0 ? (
        <p className="rounded-2xl bg-subtle px-4 py-5 text-center text-sm text-muted">
          No hay movimientos nuevos en los últimos {days} días. Los que ya revisaste no vuelven a aparecer.
        </p>
      ) : (
        <>
          <ul className="space-y-3">
            {rows.map((r, i) => (
              <li key={r.email.id} className={`rounded-2xl p-3 ring-1 transition ${r.selected ? 'bg-surface ring-line' : 'bg-subtle/60 opacity-60 ring-transparent'}`}>
                <RowView row={r} onChange={(patch) => update(i, patch)} />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">Los que desmarques no se agregan y no volverán a aparecer.</p>
          <Button className="w-full py-3.5 text-base" disabled={saving} onClick={() => void save()}>
            {selected === 0 ? 'Listo (no agregar nada)' : selected === 1 ? 'Agregar 1 movimiento' : `Agregar ${selected} movimientos`}
          </Button>
        </>
      )}
    </div>
  )
}

function RowView({ row, onChange }: { row: Row; onChange: (p: Partial<Row>) => void }) {
  const p = row.email.parsed
  const check = (
    <input
      type="checkbox"
      checked={row.selected}
      onChange={(e) => onChange({ selected: e.target.checked })}
      className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]"
      aria-label="Agregar este movimiento"
    />
  )

  if (p.kind === 'payroll') {
    return (
      <div className="flex gap-3">
        {check}
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-xs font-bold text-accent">Ingreso · Rol de pagos</p>
            <p className="font-bold">{row.concept}</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs text-muted">¿Cuánto te llegó (neto)? Revísalo en el PDF del rol.</span>
            <MoneyInput value={row.net} onChange={(e) => onChange({ net: e.target.value })} disabled={!row.selected} />
          </label>
          <p className="text-xs text-muted">Se guarda como tu sueldo de {monthLabel(p.month)} (los descuentos se mantienen).</p>
        </div>
      </div>
    )
  }

  if (p.kind === 'savings') {
    return (
      <div className="flex gap-3">
        {check}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-accent">Ahorro programado · día {p.day} de cada mes</p>
            <p className="num font-extrabold">{formatMoney(p.amountCents)}</p>
          </div>
          <TextInput
            value={row.concept}
            onChange={(e) => onChange({ concept: e.target.value })}
            maxLength={60}
            disabled={!row.selected}
            aria-label="Concepto"
            className="py-2 text-[15px]"
          />
          <p className="text-xs text-muted">
            Se guarda como gasto fijo en Deudas y ahorro, desde el próximo mes{p.account ? ` (cuenta ${p.account})` : ''}. Si ya lo tenías, se
            actualiza el monto y el día.
          </p>
        </div>
      </div>
    )
  }

  const m: BankMovement = p
  const isIncome = m.direction === 'in'
  return (
    <div className="flex gap-3">
      {check}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <p className={`text-xs font-bold ${isIncome ? 'text-accent' : 'text-muted'}`}>
            {m.own ? 'Entre tus cuentas' : isIncome ? 'Ingreso' : 'Gasto'} · {MOVEMENT_LABEL[m.detail.type]} · {shortDate(m.date)}
          </p>
          <p className={`num font-extrabold ${isIncome ? 'text-accent' : ''}`}>
            {isIncome ? '+' : ''}
            {formatMoney(m.amountCents)}
          </p>
        </div>
        <TextInput
          value={row.concept}
          onChange={(e) => onChange({ concept: e.target.value })}
          maxLength={60}
          disabled={!row.selected}
          aria-label="Concepto"
          className="py-2 text-[15px]"
        />
        {!isIncome && row.selected && (
          <Segmented ariaLabel="Categoría" value={row.category} options={categoryOptions} onChange={(c) => onChange({ category: c })} />
        )}
        <MovementDetailView detail={m.detail} compact />
        {row.matched && (
          <p className="rounded-lg bg-warn-soft px-2.5 py-1.5 text-xs text-warn-ink">
            Parece ser tu compra diferida “{row.matched}”: sus cuotas ya se cuentan cada mes. Márcala solo si es otra compra.
          </p>
        )}
        {!isIncome && m.detail.type === 'compra' && row.selected && <DeferOption row={row} amountCents={m.amountCents} onChange={onChange} />}
        {m.own && (
          <p className="text-xs text-muted">
            {m.detail.type === 'ahorro'
              ? 'Ya cuenta si tienes el ahorro como gasto fijo. Márcalo solo si no lo tienes.'
              : 'Parece que va a una cuenta tuya, así que no es un gasto. Márcalo si no lo es.'}
          </p>
        )}
        {m.detail.type === 'retiro' && (
          <p className="text-xs text-muted">Márcalo si no vas a registrar en qué gastas ese efectivo.</p>
        )}
      </div>
    </div>
  )
}

function DeferOption({ row, amountCents, onChange }: { row: Row; amountCents: number; onChange: (p: Partial<Row>) => void }) {
  const d = row.defer
  const rate = d ? Number(d.rate.replace(',', '.') || '0') : 0
  const cost = d && Number.isFinite(rate) && rate >= 0 && rate <= 60 ? installmentCost(amountCents, d.months, rate) : null
  return (
    <div className="rounded-xl bg-subtle/70 p-2.5">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={!!d}
          onChange={(e) => onChange({ defer: e.target.checked ? { months: 3, rate: '0' } : undefined })}
          className="h-4.5 w-4.5 accent-[var(--accent)]"
        />
        La diferí (la pago en cuotas)
      </label>
      {d && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cuotas">
            {COMMON_TERMS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={d.months === n}
                onClick={() => onChange({ defer: { ...d, months: n } })}
                className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 transition ${d.months === n ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink-2 ring-line'}`}
              >
                {n} meses
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">
            <span className="flex-1">Interés anual (0 = sin intereses)</span>
            <span className="w-20 shrink-0">
              <TextInput
                inputMode="decimal"
                value={d.rate}
                onChange={(e) => onChange({ defer: { ...d, rate: e.target.value } })}
                aria-label="Interés anual"
                className="py-1.5 text-sm"
              />
            </span>
            %
          </label>
          {cost ? (
            <p className="num text-xs text-ink-2">
              Cuota de unos <strong>{formatMoney(cost.monthlyCents)}</strong> al mes desde el mes siguiente a la compra
              {cost.interestCents > 0 ? `; pagarás ${formatMoney(cost.interestCents)} de intereses` : ''}. Se guarda en Deudas → Compras diferidas y cada cuota
              cuenta como gasto (no la compra completa).
              {rate > MAX_CONSUMER_RATE_PCT && <span className="block font-semibold text-danger">Ese interés pasa el tope del Banco Central ({String(MAX_CONSUMER_RATE_PCT).replace('.', ',')} %).</span>}
            </p>
          ) : (
            <p className="text-xs text-danger">Revisa el interés (0 a 60 %).</p>
          )}
        </div>
      )}
    </div>
  )
}
