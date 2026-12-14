import { useCallback, useEffect, useState } from 'react'
import { db, type Settings } from '../db/schema'
import { saveGmailImport, type GmailImportItem } from '../db/actions'
import { connectGmail, fetchBankEmails, gmailConfigured, GmailAuthError, hasGmailToken, isIosHomeScreenApp, type FoundEmail } from '../cloud/gmail'
import { markOwnTransfers, MOVEMENT_LABEL, suggestCategory, suggestConcept, type BankMovement } from '../lib/bankEmails'
import { centsToInput, formatMoney } from '../lib/money'
import { monthLabel, shortDate } from '../lib/months'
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
          // Entre tus cuentas o retiros de efectivo: se proponen desmarcados (no son gastos en sí).
          const selected = !p.own && p.detail.type !== 'retiro'
          next.push({ email, selected, concept, category, net: '' })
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

  if (phase.name === 'connect' && isIosHomeScreenApp()) {
    return <SafariGuide />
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

/** En la app instalada del iPhone, Google no puede devolver el permiso: hay que hacerlo desde Safari. */
function SafariGuide() {
  const link = 'https://olivoapp.github.io/#gastos'
  return (
    <div className="space-y-4 text-sm text-ink-2">
      <p>
        En la app instalada del iPhone, Apple no deja que Google le devuelva el permiso a Olivo. Hazlo desde <strong>Safari</strong>:
      </p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Copia el link con el botón de abajo.</li>
        <li>Abre Safari, pégalo y entra con tu usuario de Olivo.</li>
        <li>Toca Gmail, conecta e importa.</li>
      </ol>
      <p className="text-muted">Lo que importes en Safari se guarda en tu cuenta y aparece aquí solo.</p>
      <Button
        className="w-full"
        onClick={() =>
          navigator.clipboard
            .writeText(link)
            .then(() => showToast('Link copiado. Pégalo en Safari.'))
            .catch(() => showToast(link, 'info'))
        }
      >
        Copiar link para Safari
      </Button>
    </div>
  )
}
