import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Invoice, type Settings } from '../db/schema'
import { updateSettings } from '../db/actions'
import { deleteInvoice, saveInvoices, setInvoiceCategory } from '../db/invoices'
import { connectGmail, fetchInvoiceEmails, gmailConfigured, GmailAuthError, hasGmailToken } from '../cloud/gmail'
import {
  computeRebate,
  parseInvoiceXml,
  parseSriReport,
  REBATE_PCT,
  RUBRO_HINT,
  RUBRO_LABEL,
  RUBROS,
  SRI_YEARS,
  totalsByRubro,
  type ParsedInvoice,
  type SriCategory,
  type SriRubro,
} from '../lib/sriInvoice'
import { formatMoney } from '../lib/money'
import { shortDate, todayISO } from '../lib/months'
import { Button, Card, ProgressBar, SectionTitle, Segmented } from './ui'
import { Sheet } from './Sheet'
import { MenuRow } from './nav'
import { AlertTriangle, DocIcon, InfoCircle, MailIcon, ShieldIcon } from './icons'
import { showToast, toastError } from './toast'

const RUBRO_COLOR: Record<SriRubro, string> = {
  vivienda: 'bg-[#56652a]',
  alimentacion: 'bg-[#a9ba6c]',
  salud: 'bg-[#7a1f2e]',
  educacion: 'bg-[#2f5566]',
  vestimenta: 'bg-[#b08a3e]',
  turismo: 'bg-[#8a6f9e]',
}

const CARGAS = [
  { value: '0', label: '0' },
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4' },
  { value: '5', label: '5+' },
]

type Filter = 'todas' | 'pendiente' | SriRubro | 'no' | 'cf'

type Busy = { name: 'idle' } | { name: 'waiting' } | { name: 'loading'; done: number; total: number } | { name: 'files' }

/** Gastos personales para el SRI: facturas del año, rubros y rebaja estimada del Impuesto a la Renta. */
export function SriExpenses({ settings }: { settings: Settings }) {
  const thisYear = Number(todayISO().slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const [filter, setFilter] = useState<Filter>('todas')
  const [busy, setBusy] = useState<Busy>({ name: 'idle' })
  const [result, setResult] = useState<string | null>(null)
  const [editing, setEditing] = useState<Invoice | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const invoices = useLiveQuery(() => db.invoices.where('date').between(`${year}-01-01`, `${year}-12-31`, true, true).reverse().sortBy('date'), [year])

  if (!invoices) return null
  const cargas = settings.sriCargas ?? 0
  const special = settings.sriSpecial ?? false
  const t = totalsByRubro(invoices, year)
  const r = computeRebate(t.totalCents, year, cargas, special)
  const cf = invoices.filter((i) => i.consumidorFinal)
  const approx = invoices.some((i) => i.approx && !i.consumidorFinal && i.category !== 'no')
  const list = invoices.filter((i) =>
    filter === 'todas' ? true : filter === 'cf' ? i.consumidorFinal : filter === 'pendiente' ? i.category === 'pendiente' && !i.consumidorFinal : i.category === filter && !i.consumidorFinal,
  )
  const ratio = r.limitCents > 0 ? t.totalCents / r.limitCents : 0

  async function searchGmail() {
    setResult(null)
    try {
      if (!hasGmailToken()) {
        setBusy({ name: 'waiting' })
        await connectGmail('plan/sri')
      }
      setBusy({ name: 'loading', done: 0, total: 0 })
      const skip = new Set((await db.importedEmails.toArray()).filter((e) => e.id.startsWith('sri:')).map((e) => e.id.slice(4)))
      const found = await fetchInvoiceEmails(new Date(year, 0, 1), skip, (done, total) => setBusy({ name: 'loading', done, total }))
      const parsed: ParsedInvoice[] = []
      for (const f of found) for (const x of f.xmls) {
        const p = parseInvoiceXml(x)
        if (p.ok) parsed.push(p.invoice)
      }
      const res = await saveInvoices(db, parsed, 'gmail', found.map((f) => f.id))
      setResult(
        found.length === 0
          ? 'No hay correos nuevos con facturas. Los que ya revisé no se vuelven a abrir.'
          : `Revisé ${found.length} ${found.length === 1 ? 'correo' : 'correos'}: ${res.added} ${res.added === 1 ? 'factura nueva' : 'facturas nuevas'}${res.existing ? `, ${res.existing} ya estaban` : ''}.`,
      )
    } catch (e) {
      setResult(e instanceof GmailAuthError || e instanceof Error ? e.message : 'No se pudieron leer los correos.')
    } finally {
      setBusy({ name: 'idle' })
    }
  }

  async function readFiles(files: FileList) {
    setResult(null)
    setBusy({ name: 'files' })
    try {
      const parsed: ParsedInvoice[] = []
      let bad = 0
      let report = false
      for (const file of Array.from(files).slice(0, 500)) {
        if (file.size > 5_000_000) {
          bad++
          continue
        }
        const text = await file.text()
        if (/\.xml$/i.test(file.name) || /<(factura|autorizacion|comprobante)[\s>]/.test(text.slice(0, 5000))) {
          const p = parseInvoiceXml(text)
          if (p.ok) parsed.push(p.invoice)
          else bad++
        } else {
          const rep = parseSriReport(text)
          if (rep) {
            report = true
            parsed.push(...rep.invoices)
            bad += rep.skipped
          } else bad++
        }
      }
      const res = await saveInvoices(db, parsed, report ? 'reporte' : 'archivo')
      setResult(
        `${res.added} ${res.added === 1 ? 'factura nueva' : 'facturas nuevas'}${res.existing ? `, ${res.existing} ya estaban` : ''}${bad ? `, ${bad} no ${bad === 1 ? 'era factura' : 'eran facturas'} o no se pudo leer` : ''}.`,
      )
    } catch (e) {
      toastError(e)
    } finally {
      setBusy({ name: 'idle' })
    }
  }

  const years = [thisYear, thisYear - 1]

  return (
    <>
      <section className="hero-glow animate-rise relative overflow-hidden rounded-[24px] p-5 text-hero-ink">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12.5px] font-semibold text-hero-muted">Rebaja estimada del Impuesto a la Renta</p>
          <div className="flex gap-1 rounded-full bg-white/10 p-0.5" role="radiogroup" aria-label="Año">
            {years.map((y) => (
              <button
                key={y}
                type="button"
                role="radio"
                aria-checked={y === year}
                onClick={() => setYear(y)}
                className={`num rounded-full px-2.5 py-1 text-[12px] font-bold transition ${y === year ? 'bg-white/90 text-[#151513]' : 'text-hero-muted'}`}
              >
                {y}
              </button>
            ))}
          </div>
        </div>
        <p className="num mt-1.5 text-[40px] leading-none font-extrabold tracking-tight">{formatMoney(r.rebateCents)}</p>
        <p className="mt-1.5 text-[12.5px] text-hero-muted">
          {REBATE_PCT} % de tus gastos personales, hasta {formatMoney(r.maxRebateCents)}
        </p>
        <div className="mt-4">
          <ProgressBar ratio={Math.min(1, ratio)} colorClass="bg-[#a9ba6c]" track="bg-white/12" />
          <div className="num mt-2 flex justify-between gap-2 text-[11.5px] font-semibold text-hero-muted">
            <span>Llevas {formatMoney(t.totalCents)}</span>
            <span>Tope {formatMoney(r.limitCents)}</span>
          </div>
        </div>
        <p className="mt-3 border-t border-white/10 pt-3 text-[13px] leading-snug">
          {r.missingCents > 0
            ? `Te faltan ${formatMoney(r.missingCents)} en facturas a tu nombre para la rebaja máxima.`
            : 'Ya llegaste al tope: tienes la rebaja máxima.'}
        </p>
      </section>

      <Card>
        <SectionTitle subtitle="Las facturas electrónicas te llegan al correo como XML. Olivo las lee en tu teléfono.">Trae tus facturas</SectionTitle>
        <div className="grid gap-2">
          <Button onClick={() => void searchGmail()} disabled={busy.name !== 'idle' || !gmailConfigured}>
            <MailIcon width={18} height={18} />
            {busy.name === 'waiting'
              ? 'Esperando a Google…'
              : busy.name === 'loading'
                ? busy.total > 0
                  ? `Leyendo correos… ${busy.done} de ${busy.total}`
                  : 'Buscando correos…'
                : `Buscar facturas de ${year} en Gmail`}
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy.name !== 'idle'}>
            <DocIcon width={18} height={18} />
            {busy.name === 'files' ? 'Leyendo archivos…' : 'Subir XML o reporte del SRI'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".xml,.txt,.csv,text/xml,application/xml,text/plain,text/csv"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void readFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
        {result && (
          <p role="status" className="mt-3 rounded-xl bg-subtle px-3 py-2 text-sm text-ink-2">
            {result}
          </p>
        )}
        <p className="mt-3 text-xs text-muted">
          El reporte está en SRI en línea → Facturación electrónica → Comprobantes electrónicos recibidos (descarga el TXT del año).
        </p>
      </Card>

      {t.pending > 0 && (
        <button type="button" onClick={() => setFilter('pendiente')} className="flex w-full items-start gap-2 rounded-2xl bg-warn-soft px-3.5 py-2.5 text-left text-sm text-warn-ink">
          <AlertTriangle width={18} height={18} className="mt-px shrink-0" />
          {t.pending === 1 ? '1 factura no tiene rubro.' : `${t.pending} facturas no tienen rubro.`} Tócalas y elige uno para que cuenten.
        </button>
      )}

      <Card>
        <SectionTitle subtitle="Solo facturas a tu nombre, sin IVA (así las cuenta el SRI).">Por rubro</SectionTitle>
        <ul className="space-y-3">
          {RUBROS.map((rb) => {
            const v = t.byRubro[rb]
            const n = invoices.filter((i) => i.category === rb && !i.consumidorFinal).length
            return (
              <li key={rb}>
                <button type="button" onClick={() => setFilter(rb)} className="w-full text-left">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="flex items-center gap-2 text-[14.5px] font-semibold">
                      <span className={`h-2.5 w-2.5 rounded-full ${RUBRO_COLOR[rb]}`} />
                      {RUBRO_LABEL[rb]}
                    </span>
                    <span className="num text-[14.5px] font-bold">{formatMoney(v)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle">
                    <div className={`h-full rounded-full ${RUBRO_COLOR[rb]}`} style={{ width: `${t.totalCents > 0 ? Math.round((v / t.totalCents) * 100) : 0}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted">{n === 0 ? RUBRO_HINT[rb] : `${n} ${n === 1 ? 'factura' : 'facturas'}`}</p>
                </button>
              </li>
            )
          })}
        </ul>
        {approx && <p className="mt-3 text-xs text-warn-ink">Algunas facturas vinieron del reporte sin el valor sin IVA: se usó el total. Súbelas en XML para el valor exacto.</p>}
      </Card>

      <Card>
        <SectionTitle subtitle="Padres, pareja e hijos que dependen de ti. Con más cargas, el tope sube.">Tus cargas familiares</SectionTitle>
        <Segmented ariaLabel="Cargas familiares" value={String(Math.min(cargas, 5))} options={CARGAS} onChange={(v) => void updateSettings(db, { sriCargas: Number(v) })} />
        <label className="mt-3 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={special}
            onChange={(e) => void updateSettings(db, { sriSpecial: e.target.checked })}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
          />
          <span className="text-ink-2">Tú o una carga tiene discapacidad o una enfermedad catastrófica, rara o huérfana (el tope sube a 100 canastas).</span>
        </label>
        <p className="num mt-3 text-xs text-muted">
          Tope: {r.canastas} canastas básicas de {formatMoney(SRI_YEARS[2026].canastaCents)} = {formatMoney(r.limitCents)}.
          {r.approxYear ? ` Todavía no hay canasta oficial para ${year}: se usa la de 2026.` : ''}
        </p>
      </Card>

      <Card className="!px-0 !pb-1.5">
        <div className="px-4">
          <SectionTitle subtitle={`${invoices.length} ${invoices.length === 1 ? 'factura' : 'facturas'} de ${year}`}>Tus facturas</SectionTitle>
        </div>
        <div className="-mt-1 mb-2 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filtrar facturas">
          {(['todas', 'pendiente', ...RUBROS, 'no', 'cf'] as Filter[]).map((f) => {
            const label = f === 'todas' ? 'Todas' : f === 'cf' ? `Consumidor final (${cf.length})` : f === 'pendiente' ? `Sin rubro (${t.pending})` : f === 'no' ? 'No cuentan' : RUBRO_LABEL[f].split(',')[0]
            if ((f === 'cf' && cf.length === 0) || (f === 'pendiente' && t.pending === 0)) return null
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${filter === f ? 'bg-primary text-on-primary' : 'bg-surface text-ink-2 ring-1 ring-line'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
        {list.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted">{invoices.length === 0 ? 'Todavía no hay facturas de este año. Búscalas en Gmail o sube los XML.' : 'No hay facturas con este filtro.'}</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {list.slice(0, 300).map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => setEditing(i)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition active:bg-subtle">
                  <span className={`h-8 w-[3px] shrink-0 rounded-full ${i.consumidorFinal || i.category === 'no' ? 'bg-line' : i.category === 'pendiente' ? 'bg-warn' : RUBRO_COLOR[i.category]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{i.supplier}</span>
                    <span className={`block truncate text-xs ${i.category === 'pendiente' && !i.consumidorFinal ? 'font-semibold text-warn-ink' : 'text-muted'}`}>
                      {shortDate(i.date)} · {i.consumidorFinal ? 'Consumidor final: no cuenta' : RUBRO_LABEL[i.category]}
                    </span>
                  </span>
                  <span className={`num shrink-0 font-bold ${i.consumidorFinal || i.category === 'no' ? 'text-muted line-through' : ''}`}>{formatMoney(i.baseCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle>Qué hacer con esto</SectionTitle>
        <ul className="space-y-2.5 text-sm text-ink-2">
          <li className="flex gap-2.5">
            <InfoCircle width={17} height={17} className="mt-0.5 shrink-0 text-accent" />
            <span>
              <b>Pide siempre factura con tu cédula.</b> Las de “consumidor final” no cuentan.
            </span>
          </li>
          <li className="flex gap-2.5">
            <InfoCircle width={17} height={17} className="mt-0.5 shrink-0 text-accent" />
            <span>
              <b>En febrero</b> entrega a tu empleador la proyección de gastos personales del año (así te retienen menos cada mes).
            </span>
          </li>
          <li className="flex gap-2.5">
            <InfoCircle width={17} height={17} className="mt-0.5 shrink-0 text-accent" />
            <span>
              <b>En febrero del año siguiente</b> presenta el anexo de gastos personales en SRI en línea (la fecha depende del noveno dígito de tu cédula). Si no lo presentas, la multa es de unos $30.
            </span>
          </li>
        </ul>
        <p className="mt-3 flex gap-2 text-xs text-muted">
          <ShieldIcon width={15} height={15} className="mt-px shrink-0" />
          Es un cálculo de ayuda con las reglas de {year === 2026 || r.approxYear ? 2026 : year}. Lo que vale es lo que tiene el SRI: revísalo en SRI en línea antes de declarar. La rebaja tampoco puede ser mayor que el impuesto que te toca pagar.
        </p>
      </Card>

      {editing && <InvoiceSheet invoice={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function InvoiceSheet({ invoice: i, onClose }: { invoice: Invoice; onClose: () => void }) {
  const [all, setAll] = useState(true)
  const others = useLiveQuery(() => db.invoices.filter((x) => x.ruc === i.ruc && x.id !== i.id).count(), [i.id])

  async function choose(c: SriCategory) {
    try {
      const n = await setInvoiceCategory(db, i.id, c, all && (others ?? 0) > 0)
      showToast(n > 1 ? `${n} facturas de ${i.supplier}: ${RUBRO_LABEL[c]}` : `Rubro: ${RUBRO_LABEL[c]}`)
      onClose()
    } catch (e) {
      toastError(e)
    }
  }

  return (
    <Sheet title={i.supplier} onClose={onClose}>
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-subtle p-3.5 text-sm">
          <dt className="text-muted">Fecha</dt>
          <dd className="text-right font-semibold">{shortDate(i.date)}</dd>
          <dt className="text-muted">Sin IVA (cuenta)</dt>
          <dd className="num text-right font-bold">{formatMoney(i.baseCents)}</dd>
          <dt className="text-muted">Total pagado</dt>
          <dd className="num text-right font-semibold">{formatMoney(i.totalCents)}</dd>
          <dt className="text-muted">Factura</dt>
          <dd className="num truncate text-right font-semibold">{i.number}</dd>
          {i.buyerName && (
            <>
              <dt className="text-muted">A nombre de</dt>
              <dd className="truncate text-right font-semibold">{i.buyerName}</dd>
            </>
          )}
        </dl>
        {i.items && <p className="text-xs text-muted">{i.items}</p>}
        {i.consumidorFinal ? (
          <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">Esta factura es a “consumidor final”: no sirve para gastos personales. La próxima vez pide factura con tu cédula.</p>
        ) : (
          <>
            <div>
              <p className="eyebrow mb-2">¿En qué rubro va?</p>
              <div className="grid grid-cols-2 gap-2">
                {([...RUBROS, 'no'] as SriCategory[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => void choose(c)}
                    className={`min-h-11 rounded-xl px-3 py-2 text-left text-[13.5px] font-bold ring-1 transition active:scale-[0.98] ${
                      i.category === c ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line'
                    }`}
                  >
                    {RUBRO_LABEL[c]}
                  </button>
                ))}
              </div>
            </div>
            {(others ?? 0) > 0 && (
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
                <span className="text-ink-2">
                  Aplicar también a las otras {others} {others === 1 ? 'factura' : 'facturas'} de este proveedor
                </span>
              </label>
            )}
          </>
        )}
        <Button
          variant="ghost"
          className="w-full text-danger"
          onClick={() => {
            if (window.confirm('¿Quitar esta factura de Olivo? (No se borra del SRI ni de tu correo.)')) {
              void deleteInvoice(db, i.id).then(onClose, toastError)
            }
          }}
        >
          Quitar esta factura
        </Button>
      </div>
    </Sheet>
  )
}

/** Fila del menú de Plan con la rebaja estimada del año. */
export function SriMenuRow({ settings, onClick }: { settings: Settings; onClick: () => void }) {
  const year = Number(todayISO().slice(0, 4))
  const invoices = useLiveQuery(() => db.invoices.where('date').between(`${year}-01-01`, `${year}-12-31`, true, true).toArray(), [year])
  const t = invoices ? totalsByRubro(invoices, year) : null
  const r = t ? computeRebate(t.totalCents, year, settings.sriCargas ?? 0, settings.sriSpecial ?? false) : null
  return (
    <MenuRow
      icon={DocIcon}
      tone="sky"
      title="Gastos personales (SRI)"
      detail={
        !invoices || invoices.length === 0
          ? 'Tus facturas y cuánto te rebajan del impuesto'
          : t && t.pending > 0
            ? `${t.pending} ${t.pending === 1 ? 'factura' : 'facturas'} sin rubro`
            : `${invoices.length} ${invoices.length === 1 ? 'factura' : 'facturas'} de ${year}`
      }
      value={r && r.rebateCents > 0 ? formatMoney(r.rebateCents) : undefined}
      valueTone={t && t.pending > 0 ? 'warn' : undefined}
      onClick={onClick}
    />
  )
}
