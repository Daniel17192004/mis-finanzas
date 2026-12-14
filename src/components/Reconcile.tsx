import { useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Expense, type ExtraIncome } from '../db/schema'
import { addExpense, addExtraIncome, updateExpense } from '../db/actions'
import { parseStatement, statementConcept, statementMonth, type ParsedStatement, type StatementTx } from '../lib/statement'
import { isCardStatement, reconcile, statementRange, type OlivoItem } from '../lib/reconcile'
import { PdfPasswordError, readPdfLines } from '../lib/pdfText'
import { suggestCategory } from '../lib/bankEmails'
import { computeNetIncome } from '../lib/income'
import { formatMoney } from '../lib/money'
import { currentMonthKey, dateInMonth, daysInMonth, monthLabel, shortDate } from '../lib/months'
import type { Category } from '../lib/types'
import { validateText } from '../lib/validation'
import { Button, Card, SectionTitle, Segmented, TextInput } from './ui'
import { categoryOptions } from './catStyle'
import { AlertTriangle, CheckCircle, DocIcon, InfoCircle, ShieldIcon } from './icons'
import { Sheet } from './Sheet'
import { ExpenseForm } from './ExpenseForm'
import { showToast, toastError } from './toast'

/**
 * Conciliar con el banco: el usuario sube el estado de cuenta (PDF) y se compara con lo
 * registrado en Olivo. El PDF se lee en el teléfono; no se sube ni se guarda (ni su clave).
 */

const MAX_BYTES = 15 * 1024 * 1024

interface Loaded {
  fileName: string
  parsed: ParsedStatement
}

// Solo en memoria mientras la app está abierta, para no perderlo al ir y volver de otra pantalla.
let lastLoaded: Loaded | null = null

type Phase =
  | { name: 'pick' }
  | { name: 'reading' }
  | { name: 'password'; file: File; wrong: boolean }
  | { name: 'error'; message: string }
  | { name: 'result'; loaded: Loaded }

export function Reconcile() {
  const [phase, setPhase] = useState<Phase>(() => (lastLoaded ? { name: 'result', loaded: lastLoaded } : { name: 'pick' }))
  const inputRef = useRef<HTMLInputElement>(null)

  async function read(file: File, password?: string) {
    if (file.size > MAX_BYTES) return setPhase({ name: 'error', message: 'El archivo es muy grande (más de 15 MB). ¿Seguro que es el estado de cuenta?' })
    setPhase({ name: 'reading' })
    try {
      const lines = await readPdfLines(await file.arrayBuffer(), password)
      const guess = currentMonthKey()
      // Primera lectura para saber el mes; la segunda resuelve bien el año de fechas como "05 DIC".
      const month = statementMonth(parseStatement(lines, guess).txs, guess)
      const parsed = parseStatement(lines, month)
      if (parsed.txs.length === 0) {
        const scanned = lines.join('').trim().length < 20
        return setPhase({
          name: 'error',
          message: scanned
            ? 'Este PDF parece una foto escaneada: no tiene texto que se pueda leer. Descarga el estado de cuenta desde la app o la web del banco.'
            : 'No encontré movimientos en este PDF. ¿Es el estado de cuenta mensual? Si sí, avísanos de qué banco es para enseñarle a Olivo a leerlo.',
        })
      }
      lastLoaded = { fileName: file.name, parsed }
      setPhase({ name: 'result', loaded: lastLoaded })
    } catch (e) {
      if (e instanceof PdfPasswordError) return setPhase({ name: 'password', file, wrong: e.wrong })
      setPhase({ name: 'error', message: e instanceof Error && e.message ? `No se pudo leer el PDF. ${e.message}` : 'No se pudo leer el PDF.' })
    }
  }

  function pickAnother() {
    lastLoaded = null
    setPhase({ name: 'pick' })
    setTimeout(() => inputRef.current?.click(), 0)
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf,.pdf"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void read(f)
      }}
    />
  )

  if (phase.name === 'result') return <Result loaded={phase.loaded} onAnother={pickAnother} fileInput={fileInput} />

  return (
    <>
      {fileInput}
      {phase.name === 'password' ? (
        <PasswordStep
          wrong={phase.wrong}
          onCancel={() => setPhase({ name: 'pick' })}
          onSubmit={(pw) => void read(phase.file, pw)}
        />
      ) : (
        <Card>
          <div className="flex flex-col items-center px-2 py-3 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-[20px] bg-accent-soft text-accent-ink">
              <DocIcon width={26} height={26} />
            </span>
            <p className="mt-3 text-[17px] font-extrabold tracking-[-0.01em]">Sube tu estado de cuenta</p>
            <p className="mt-1 max-w-xs text-sm text-muted">
              El PDF mensual de tu cuenta o tarjeta. Olivo te dice qué cuadra, qué te faltó registrar y qué no aparece en el banco.
            </p>
            <Button className="mt-4 w-full" onClick={() => inputRef.current?.click()} disabled={phase.name === 'reading'}>
              {phase.name === 'reading' ? 'Leyendo el PDF…' : 'Elegir PDF'}
            </Button>
            {phase.name === 'error' && (
              <p role="alert" className="mt-3 w-full rounded-xl bg-danger-soft px-3 py-2 text-left text-sm text-danger-ink">
                {phase.message}
              </p>
            )}
          </div>
        </Card>
      )}

      <Card>
        <SectionTitle>Cómo hacerlo</SectionTitle>
        <ol className="space-y-2.5 text-sm text-ink-2">
          {[
            'Descarga el estado de cuenta del mes desde la app o la web de tu banco (o del correo que te mandan).',
            'Tócalo aquí en “Elegir PDF”. Si tiene clave, te la pido (muchas veces es tu cédula).',
            'Revisa lo que no cuadra y agrega en un toque lo que te faltó.',
          ].map((t, i) => (
            <li key={i} className="flex gap-3">
              <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-extrabold text-ink-2">{i + 1}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </Card>

      <p className="flex items-start gap-2 px-1 text-xs text-muted">
        <ShieldIcon width={16} height={16} className="mt-px shrink-0" />
        El PDF se lee aquí en tu teléfono: no se sube a internet ni se guarda, y la clave tampoco.
      </p>
    </>
  )
}

function PasswordStep({ wrong, onSubmit, onCancel }: { wrong: boolean; onSubmit: (pw: string) => void; onCancel: () => void }) {
  const [pw, setPw] = useState('')
  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (pw) onSubmit(pw)
        }}
        className="space-y-3"
      >
        <SectionTitle subtitle="Los bancos suelen proteger el PDF con tu número de cédula.">Este PDF tiene clave</SectionTitle>
        <TextInput
          type="password"
          autoComplete="off"
          autoFocus
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Clave del PDF"
          aria-label="Clave del PDF"
          invalid={wrong}
        />
        {wrong && (
          <p role="alert" className="text-sm text-danger">
            Esa clave no abre el PDF. Prueba otra vez.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!pw}>
            Abrir
          </Button>
        </div>
        <p className="text-xs text-muted">La clave solo se usa para abrir el archivo. No se guarda.</p>
      </form>
    </Card>
  )
}

// ---------- Resultado ----------

interface OlivoSource {
  items: OlivoItem[]
  expenses: Map<string, Expense>
  extras: Map<string, ExtraIncome>
  learned: Map<string, Category>
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function monthsBetween(from: string, to: string): string[] {
  const out: string[] = []
  let [y, m] = from.slice(0, 7).split('-').map(Number)
  const end = to.slice(0, 7)
  for (let i = 0; i < 24; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    out.push(key)
    if (key >= end) break
    m++
    if (m > 12) [y, m] = [y + 1, 1]
  }
  return out
}

async function loadOlivo(from: string, to: string, card: boolean): Promise<OlivoSource> {
  // Unos días antes y después para cuadrar compras que el banco registra más tarde.
  const lo = shiftDate(from, -7)
  const hi = shiftDate(to, 7)
  const months = monthsBetween(shiftDate(from, -31), hi)
  const [expenses, extras, incomes, recent] = await Promise.all([
    db.expenses.where('date').between(lo, hi, true, true).toArray(),
    card ? Promise.resolve([] as ExtraIncome[]) : db.extraIncomes.where('month').anyOf(months).toArray(),
    card ? Promise.resolve([]) : db.monthIncomes.where('month').anyOf(months).toArray(),
    db.expenses.orderBy('date').reverse().limit(300).toArray(),
  ])
  const items: OlivoItem[] = []
  const expMap = new Map<string, Expense>()
  const extraMap = new Map<string, ExtraIncome>()
  for (const e of expenses) {
    const key = `e:${e.id}`
    expMap.set(key, e)
    items.push({ key, date: e.date, concept: e.concept, amountCents: e.amountCents, direction: 'out' })
  }
  for (const x of extras) {
    if (x.date < lo || x.date > hi) continue
    const key = `x:${x.id}`
    extraMap.set(key, x)
    items.push({ key, date: x.date, concept: x.concept, amountCents: x.amountCents, direction: 'in' })
  }
  for (const mi of incomes) {
    const net = computeNetIncome(mi.grossCents, mi.deductions).netCents
    if (net <= 0) continue
    // Sin fecha exacta: se toma el día 15 y cuadra con un depósito de ese mes (o de unos días antes o después).
    items.push({ key: `s:${mi.month}`, date: dateInMonth(mi.month, 15), concept: `Sueldo ${monthLabel(mi.month)}`, amountCents: net, direction: 'in', flexible: true })
  }
  const learned = new Map(recent.map((e) => [e.concept.toLowerCase(), e.category] as const).reverse())
  return { items, expenses: expMap, extras: extraMap, learned }
}

function periodLabel(from: string, to: string): string {
  if (from.slice(0, 7) === to.slice(0, 7) && from.endsWith('-01') && to.slice(8) === String(daysInMonth(to.slice(0, 7)))) return monthLabel(from.slice(0, 7))
  return `Del ${shortDate(from)} al ${shortDate(to)}`
}

function Result({ loaded, onAnother, fileInput }: { loaded: Loaded; onAnother: () => void; fileInput: ReactNode }) {
  const { txs, openingCents, closingCents } = loaded.parsed
  const card = isCardStatement(txs)
  const range = statementRange(txs)!
  const data = useLiveQuery(async () => {
    const src = await loadOlivo(range.from, range.to, card)
    // En tarjetas, los abonos son pagos a la tarjeta: no son ingresos, no se concilian.
    const bank = card ? txs.filter((t) => t.direction === 'out') : txs
    return { src, result: reconcile(bank, src.items, range) }
  }, [loaded])
  const [editing, setEditing] = useState<Expense | null>(null)
  const [showMatched, setShowMatched] = useState(false)

  if (!data) return <Card><p className="py-6 text-center text-sm text-muted">Comparando…</p></Card>
  const { src, result } = data
  const cardPayments = card ? txs.filter((t) => t.direction === 'in') : []
  const pending = result.bankOnly.length + result.different.length + result.olivoOnly.length
  const total = result.matched.length + pending
  const ratio = total > 0 ? result.matched.length / total : 1

  // Si el banco da saldo inicial y final, revisa que se hayan leído todos los movimientos.
  const balanceCheck =
    openingCents !== undefined && closingCents !== undefined
      ? Math.abs(openingCents + result.totals.bankIn - result.totals.bankOut - closingCents) <= 1
      : undefined

  return (
    <>
      {fileInput}
      <section className="hero-glow animate-rise relative overflow-hidden rounded-[24px] p-5 text-hero-ink">
        <p className="truncate text-[12.5px] font-semibold text-hero-muted">
          {card ? 'Tarjeta' : 'Cuenta'} · {periodLabel(range.from, range.to)}
        </p>
        <div className="mt-2 flex items-center gap-2.5">
          {pending === 0 ? <CheckCircle width={26} height={26} className="text-[#a9ba6c]" /> : <AlertTriangle width={24} height={24} className="text-[#e7c879]" />}
          <p className="text-[22px] leading-tight font-extrabold tracking-[-0.02em]">
            {pending === 0 ? 'Todo cuadra' : pending === 1 ? '1 cosa por revisar' : `${pending} cosas por revisar`}
          </p>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/12">
          <div className="h-full rounded-full bg-[#a9ba6c] transition-[width] duration-500" style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
        <p className="num mt-2 text-[11.5px] font-semibold text-hero-muted">
          {result.matched.length} de {total} movimientos cuadran
        </p>
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-3.5">
          <div>
            <p className="text-[11.5px] font-semibold text-hero-muted">{card ? 'Consumos en el banco' : 'Salió según el banco'}</p>
            <p className="num mt-0.5 text-lg font-extrabold">{formatMoney(result.totals.bankOut)}</p>
            {!card && <p className="num text-[11.5px] text-hero-muted">Entró {formatMoney(result.totals.bankIn)}</p>}
          </div>
          <div>
            <p className="text-[11.5px] font-semibold text-hero-muted">Gastos en Olivo</p>
            <p className="num mt-0.5 text-lg font-extrabold">{formatMoney(result.totals.olivoOut)}</p>
            {!card && <p className="num text-[11.5px] text-hero-muted">Ingresos {formatMoney(result.totals.olivoIn)}</p>}
          </div>
        </div>
      </section>

      {balanceCheck === false && (
        <p className="flex gap-2 rounded-2xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn-ink">
          <AlertTriangle width={18} height={18} className="mt-px shrink-0" />
          Los saldos del banco no suman con lo que leí: puede que algún movimiento no se haya leído bien. Revisa contra el PDF.
        </p>
      )}

      {result.bankOnly.length > 0 && (
        // La clave cambia cuando cambia la lista (por ejemplo, después de agregar): se vuelve a armar.
        <BankOnly key={result.bankOnly.map((t) => `${t.date}|${t.amountCents}|${t.direction}|${t.description}`).join('§')} txs={result.bankOnly} learned={src.learned} />
      )}

      {result.different.length > 0 && (
        <Card className="!px-0 !pb-1.5">
          <div className="px-4">
            <SectionTitle subtitle="Parece el mismo movimiento, pero el valor no es igual.">Monto distinto</SectionTitle>
          </div>
          <ul className="divide-y divide-line/70">
            {result.different.map((m) => (
              <li key={m.olivo.key} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">{m.olivo.concept}</span>
                  <span className="num block text-xs text-muted">
                    {shortDate(m.bank.date)} · Olivo {formatMoney(m.olivo.amountCents)} · Banco {formatMoney(m.bank.amountCents)}
                  </span>
                </span>
                <Button variant="secondary" className="min-h-9 shrink-0 rounded-full px-3 py-1.5 text-[13px]" onClick={() => void applyBankAmount(m.olivo.key, m.bank.amountCents, src)}>
                  Usar {formatMoney(m.bank.amountCents)}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {result.olivoOnly.length > 0 && (
        <Card className="!px-0 !pb-1.5">
          <div className="px-4">
            <SectionTitle subtitle="Si lo pagaste en efectivo o con otra cuenta o tarjeta, está bien. Si no, revísalo.">Está en Olivo, no en el banco</SectionTitle>
          </div>
          <ul className="divide-y divide-line/70">
            {result.olivoOnly.map((o) => {
              const exp = src.expenses.get(o.key)
              return (
                <li key={o.key}>
                  <button
                    type="button"
                    disabled={!exp}
                    onClick={() => exp && setEditing(exp)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition enabled:active:bg-subtle"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold">{o.concept}</span>
                      <span className="block text-xs text-muted">
                        {o.flexible ? monthLabel(o.date.slice(0, 7)) : shortDate(o.date)} · {o.direction === 'in' ? 'Ingreso' : 'Gasto'}
                      </span>
                    </span>
                    <span className={`num shrink-0 font-bold ${o.direction === 'in' ? 'text-accent' : ''}`}>
                      {o.direction === 'in' ? '+' : ''}
                      {formatMoney(o.amountCents)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {result.matched.length > 0 && (
        <Card className="!px-0 !pb-1.5">
          <div className="px-4">
            <SectionTitle
              action={
                <button type="button" onClick={() => setShowMatched((v) => !v)} className="text-sm font-bold text-accent">
                  {showMatched ? 'Ocultar' : 'Ver'}
                </button>
              }
            >
              Cuadran ({result.matched.length})
            </SectionTitle>
          </div>
          {showMatched && (
            <ul className="divide-y divide-line/70">
              {result.matched.map((m) => (
                <li key={m.olivo.key} className="flex items-center gap-3 px-4 py-2">
                  <CheckCircle width={18} height={18} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{m.olivo.concept}</span>
                    <span className="block truncate text-xs text-muted">
                      {shortDate(m.bank.date)} · {m.bank.description}
                    </span>
                  </span>
                  <span className="num shrink-0 text-sm font-bold">{formatMoney(m.bank.amountCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {cardPayments.length > 0 && (
        <p className="flex gap-2 px-1 text-xs text-muted">
          <InfoCircle width={16} height={16} className="mt-px shrink-0" />
          {cardPayments.length === 1 ? 'Hay 1 pago o abono' : `Hay ${cardPayments.length} pagos o abonos`} a la tarjeta (
          {formatMoney(cardPayments.reduce((a, t) => a + t.amountCents, 0))}). No son ingresos, así que no se comparan.
        </p>
      )}

      <Button variant="secondary" className="w-full" onClick={onAnother}>
        Conciliar otro estado de cuenta
      </Button>
      <p className="flex items-start gap-2 px-1 text-xs text-muted">
        <ShieldIcon width={16} height={16} className="mt-px shrink-0" />
        {loaded.fileName} se leyó en tu teléfono y no se guardó.
      </p>

      {editing && (
        <Sheet title="Editar gasto" onClose={() => setEditing(null)}>
          <ExpenseForm key={editing.id} expense={editing} onDone={() => setEditing(null)} />
        </Sheet>
      )}
    </>
  )
}

async function applyBankAmount(key: string, amountCents: number, src: OlivoSource) {
  try {
    const e = src.expenses.get(key)
    if (e?.id !== undefined) {
      await updateExpense(db, e.id, { concept: e.concept, amountCents, category: e.category, date: e.date, kind: e.kind })
    } else {
      const x = src.extras.get(key)
      if (x?.id === undefined) return
      await db.extraIncomes.update(x.id, { amountCents })
    }
    showToast(`Listo: ahora es ${formatMoney(amountCents)}`)
  } catch (err) {
    toastError(err)
  }
}

interface AddRow {
  tx: StatementTx
  selected: boolean
  concept: string
  category: Category
  cash: boolean
}

function BankOnly({ txs, learned }: { txs: StatementTx[]; learned: Map<string, Category> }) {
  const [rows, setRows] = useState<AddRow[]>(() => buildRows(txs, learned))
  const [saving, setSaving] = useState(false)
  const update = (i: number, patch: Partial<AddRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const selected = rows.filter((r) => r.selected)

  async function save() {
    for (const r of selected) {
      const c = validateText(r.concept, 'El concepto')
      if (!c.ok) return toastError(new Error(c.error))
    }
    setSaving(true)
    try {
      await db.transaction('rw', db.expenses, db.recurring, db.extraIncomes, async () => {
        for (const r of selected) {
          const concept = r.concept.trim()
          if (r.tx.direction === 'in') await addExtraIncome(db, { concept, amountCents: r.tx.amountCents, date: r.tx.date })
          else await addExpense(db, { concept, amountCents: r.tx.amountCents, category: r.category, date: r.tx.date, kind: 'variable' })
        }
      })
      showToast(selected.length === 1 ? '1 movimiento agregado' : `${selected.length} movimientos agregados`)
    } catch (e) {
      toastError(e)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <SectionTitle subtitle="Márcalos y agrégalos a Olivo en un toque.">Te faltó registrar ({txs.length})</SectionTitle>
      <ul className="-mx-1 space-y-2">
        {rows.map((r, i) => {
          const isIn = r.tx.direction === 'in'
          return (
            <li key={i} className={`rounded-2xl p-3 ring-1 transition ${r.selected ? 'bg-surface ring-line' : 'bg-subtle/60 ring-transparent'}`}>
              <div className="flex gap-3">
                <input
                  type="checkbox"
                  checked={r.selected}
                  onChange={(e) => update(i, { selected: e.target.checked })}
                  className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]"
                  aria-label={`Agregar ${r.tx.description}`}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-xs text-muted">
                      <span className={`font-bold ${isIn ? 'text-accent' : 'text-ink-2'}`}>{isIn ? 'Ingreso' : 'Gasto'}</span> · {shortDate(r.tx.date)}
                      <span className="block truncate">{r.tx.description}</span>
                    </p>
                    <p className={`num shrink-0 font-extrabold ${isIn ? 'text-accent' : ''}`}>
                      {isIn ? '+' : ''}
                      {formatMoney(r.tx.amountCents)}
                    </p>
                  </div>
                  {r.cash && !r.selected && (
                    <p className="text-xs text-muted">Retiro de efectivo: márcalo solo si no vas a registrar en qué gastas ese efectivo.</p>
                  )}
                  {r.selected && (
                    <>
                      <TextInput value={r.concept} onChange={(e) => update(i, { concept: e.target.value })} maxLength={60} aria-label="Concepto" className="py-2 text-[15px]" />
                      {!isIn && <Segmented ariaLabel="Categoría" value={r.category} options={categoryOptions} onChange={(c) => update(i, { category: c })} />}
                    </>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <Button className="mt-3 w-full" disabled={saving || selected.length === 0} onClick={() => void save()}>
        {saving ? 'Agregando…' : selected.length === 0 ? 'Marca lo que quieras agregar' : selected.length === 1 ? 'Agregar 1 a Olivo' : `Agregar ${selected.length} a Olivo`}
      </Button>
    </Card>
  )
}

const CASH_RE = /\b(retiro|cajero|atm|avance de efectivo)\b/i

function buildRows(txs: StatementTx[], learned: Map<string, Category>): AddRow[] {
  return txs.map((tx) => {
    const concept = statementConcept(tx.description)
    const cash = tx.direction === 'out' && CASH_RE.test(tx.description)
    const category = learned.get(concept.toLowerCase()) ?? suggestCategory({ type: cash ? 'retiro' : 'compra', counterparty: tx.description })
    // Los gastos se proponen marcados. Los ingresos no (pueden ser entre tus cuentas), ni los retiros
    // de efectivo (lo normal es registrar en qué se gastó ese efectivo).
    return { tx, selected: tx.direction === 'out' && !cash, concept, category, cash }
  })
}
