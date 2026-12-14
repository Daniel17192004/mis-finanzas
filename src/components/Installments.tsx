import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Installment } from '../db/schema'
import { addInstallment, deleteInstallment } from '../db/actions'
import {
  committedByMonth,
  cuotaForMonth,
  cuotaLevel,
  freeOfInstallmentsMonth,
  installmentCost,
  installmentStatus,
  type CuotaLevel,
} from '../lib/installments'
import { formatMoney, formatPercent } from '../lib/money'
import { addMonths, currentMonthKey, monthLabel, monthShort, todayISO } from '../lib/months'
import { validateAmount, validateDay, validateInteger, validateRate, validateText } from '../lib/validation'
import type { Category } from '../lib/types'
import { CARD_RULES, COMMON_TERMS, MAX_CONSUMER_RATE_PCT, RULES_UPDATED } from '../lib/bankRules'
import { categoryOptions } from './catStyle'
import { Button, Card, Field, MoneyInput, ProgressBar, SectionTitle, Segmented, TextInput } from './ui'
import { Sheet } from './Sheet'
import { showToast, toastError } from './toast'

const LEVEL_STYLE: Record<CuotaLevel, { box: string; text: string; label: string }> = {
  ok: { box: 'bg-accent-soft', text: 'text-accent-ink', label: 'Bajo control' },
  cuidado: { box: 'bg-warn-soft', text: 'text-warn-ink', label: 'Cuidado' },
  peligro: { box: 'bg-danger-soft', text: 'text-danger-ink', label: 'Peligro' },
}

const LEVEL_TIP: Record<CuotaLevel, string> = {
  ok: 'Tus cuotas son menos del 10 % de tu sueldo neto.',
  cuidado: 'Tus cuotas se llevan entre el 10 % y el 20 % de tu sueldo. Evita diferir más compras.',
  peligro: 'Tus cuotas se llevan más del 20 % de tu sueldo. No difieras nada más hasta terminar alguna.',
}

/** Sección "Compras diferidas": cuotas que ya comprometen tus próximos meses. */
export function Installments({ netCents }: { netCents: number }) {
  const list = useLiveQuery(() => db.installments.toArray(), [])
  const [sheet, setSheet] = useState<'new' | 'sim' | Installment | null>(null)
  if (!list) return null
  const month = currentMonthKey()
  const active = list.filter((p) => !installmentStatus(p, month).done)
  const finished = list.filter((p) => installmentStatus(p, month).done)
  const months = committedByMonth(list, month, 12)
  const thisMonth = months[0].cents
  const pending = active.reduce((a, p) => a + installmentStatus(p, month).remainingCents, 0)
  const free = freeOfInstallmentsMonth(list, month)
  const level = cuotaLevel(thisMonth, netCents)
  const max = Math.max(1, ...months.map((m) => m.cents))

  return (
    <Card className="span-all">
      <SectionTitle
        subtitle="Compras en cuotas con tarjeta o en almacenes. Las cuotas se registran solas cada mes."
        action={
          <Button className="min-h-9 shrink-0 rounded-full px-3.5 py-1.5 text-sm" onClick={() => setSheet('new')}>
            + Diferido
          </Button>
        }
      >
        Compras diferidas
      </SectionTitle>

      {active.length === 0 ? (
        <p className="rounded-2xl bg-subtle p-3.5 text-sm text-ink-2">
          No tienes compras diferidas activas. Si compraste algo “a 3, 6 o 12 meses”, regístralo aquí y sabrás cuánto de tus próximos meses ya está
          comprometido.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-subtle p-3">
              <p className="eyebrow">Este mes</p>
              <p className="num mt-1 text-lg font-extrabold">{formatMoney(thisMonth)}</p>
            </div>
            <div className="rounded-2xl bg-subtle p-3">
              <p className="eyebrow">Por pagar</p>
              <p className="num mt-1 text-lg font-extrabold">{formatMoney(pending)}</p>
            </div>
            <div className="rounded-2xl bg-subtle p-3">
              <p className="eyebrow">Libre en</p>
              <p className="mt-1 text-lg font-extrabold capitalize">{free ? `${monthShort(free)} ${free.slice(0, 4)}` : '—'}</p>
            </div>
          </div>

          {netCents > 0 && (
            <div className={`mt-3 rounded-2xl p-3 text-sm ${LEVEL_STYLE[level].box} ${LEVEL_STYLE[level].text}`}>
              <p className="font-bold">
                {LEVEL_STYLE[level].label}: {formatPercent(thisMonth / netCents)} de tu sueldo neto se va en cuotas este mes.
              </p>
              <p className="mt-0.5 opacity-90">{LEVEL_TIP[level]}</p>
            </div>
          )}

          <div className="mt-4">
            <p className="mb-2 text-[13px] font-bold">Tus próximos 12 meses ya comprometidos</p>
            <div className="flex h-28 items-end gap-1" role="img" aria-label="Cuotas por mes en los próximos 12 meses">
              {months.map((m) => (
                <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div
                    className={`w-full rounded-t-md ${m.cents > 0 ? 'bg-wine' : 'bg-line'}`}
                    style={{ height: m.cents > 0 ? `${Math.max(6, (m.cents / max) * 100)}%` : '3px' }}
                    title={`${monthLabel(m.month)}: ${formatMoney(m.cents)}`}
                  />
                  <span className="text-[9px] font-semibold text-muted capitalize">{monthShort(m.month).slice(0, 3)}</span>
                </div>
              ))}
            </div>
          </div>

          <ul className="mt-4 divide-y divide-line">
            {active.map((p) => {
              const st = installmentStatus(p, month)
              const now = cuotaForMonth(p, month)
              const paid = p.months - st.remainingCount
              return (
                <li key={p.id}>
                  <button type="button" className="w-full py-3 text-left" onClick={() => setSheet(p)}>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{p.concept}</span>
                      <span className="num shrink-0 font-bold">{formatMoney(st.thisMonthCents || (cuotaForMonth(p, p.firstMonth)?.cents ?? 0))}/mes</span>
                    </span>
                    <span className="mt-1.5 block">
                      <ProgressBar ratio={paid / p.months} colorClass="bg-wine" size="sm" />
                    </span>
                    <span className="num mt-1 flex justify-between text-xs text-muted">
                      <span>
                        {now ? `Cuota ${now.index} de ${p.months}` : `Empieza en ${monthLabel(p.firstMonth)}`}
                        {p.card ? ` · ${p.card}` : ''}
                        {p.ratePct > 0 ? ` · ${String(p.ratePct).replace('.', ',')} %` : ' · sin intereses'}
                      </span>
                      <span>faltan {formatMoney(st.remainingCents)}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <Button variant="secondary" className="mt-3 w-full" onClick={() => setSheet('sim')}>
        ¿Me conviene diferir? Simúlalo antes de comprar
      </Button>

      <details className="group mt-3 rounded-2xl bg-subtle/70 ring-1 ring-line">
        <summary className="cursor-pointer list-none px-3.5 py-3 text-sm font-bold select-none">
          Reglas de tarjetas en Ecuador que debes conocer <span className="float-right text-muted transition group-open:rotate-90">›</span>
        </summary>
        <ul className="space-y-2.5 px-3.5 pb-3.5 text-sm">
          {CARD_RULES.map((r) => (
            <li key={r.title}>
              <p className="font-semibold">{r.title}</p>
              <p className="text-ink-2">{r.text}</p>
            </li>
          ))}
          <li className="text-xs text-muted">Actualizado a {RULES_UPDATED}. Las condiciones cambian: confirma con tu banco o en superbancos.gob.ec.</li>
        </ul>
      </details>

      {finished.length > 0 && <p className="mt-3 text-center text-xs text-muted">Ya terminaste de pagar {finished.length} {finished.length === 1 ? 'compra diferida' : 'compras diferidas'} 🎉</p>}

      {(sheet === 'new' || sheet === 'sim') && (
        <Sheet title={sheet === 'new' ? 'Nueva compra diferida' : '¿Me conviene diferir?'} onClose={() => setSheet(null)}>
          <InstallmentForm simulate={sheet === 'sim'} list={list} netCents={netCents} onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet && typeof sheet === 'object' && (
        <Sheet title={sheet.concept} onClose={() => setSheet(null)}>
          <InstallmentDetail item={sheet} onDone={() => setSheet(null)} />
        </Sheet>
      )}
    </Card>
  )
}

type Errors = Partial<Record<'concept' | 'total' | 'months' | 'rate' | 'first' | 'day', string>>

function InstallmentForm({ simulate, list, netCents, onDone }: { simulate: boolean; list: Installment[]; netCents: number; onDone: () => void }) {
  const month = currentMonthKey()
  const [concept, setConcept] = useState('')
  const [card, setCard] = useState('')
  const [total, setTotal] = useState('')
  const [monthsText, setMonthsText] = useState('12')
  const [withInterest, setWithInterest] = useState<'no' | 'si'>('no')
  const [rate, setRate] = useState('')
  const [first, setFirst] = useState(addMonths(month, 1))
  const [day, setDay] = useState('1')
  const [category, setCategory] = useState<Category>('gusto')
  const [errors, setErrors] = useState<Errors>({})

  // Vista previa en vivo (sin mostrar errores mientras escribe).
  const t = validateAmount(total)
  const m = validateInteger(monthsText, 'Las cuotas', 1, 72)
  const r = withInterest === 'no' ? ({ ok: true, value: 0 } as const) : validateRate(rate)
  const preview = t.ok && m.ok && r.ok ? installmentCost(t.value, m.value, r.value) : null
  const firstValid = /^\d{4}-(0[1-9]|1[0-2])$/.test(first)
  const impactMonth = firstValid && first > month ? first : month
  const before = committedByMonth(list, impactMonth, 1)[0].cents
  const after = before + (preview?.monthlyCents ?? 0)
  const levelAfter = cuotaLevel(after, netCents)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const c = validateText(concept, 'Qué compraste', 40)
    const d = validateDay(day)
    const next: Errors = {
      concept: c.ok ? undefined : c.error,
      total: t.ok ? undefined : t.error,
      months: m.ok ? undefined : m.error,
      rate: r.ok ? undefined : r.error,
      first: firstValid ? undefined : 'Elige el mes de la primera cuota.',
      day: d.ok ? undefined : d.error,
    }
    setErrors(next)
    if (!c.ok || !t.ok || !m.ok || !r.ok || !d.ok || !firstValid) return
    try {
      await addInstallment(
        db,
        { concept: c.value, card: card.trim().slice(0, 30) || undefined, category, totalCents: t.value, months: m.value, ratePct: r.value, firstMonth: first, day: d.value },
        month,
      )
      showToast('Compra diferida registrada')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {simulate && <p className="text-sm text-ink-2">Antes de decir “a 12 meses, por favor”, mira cuánto pagarías de verdad y cómo quedarían tus próximos meses.</p>}
      {!simulate && (
        <Field label="¿Qué compraste?" error={errors.concept}>
          <TextInput autoFocus value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="Televisor, pasajes, celular…" maxLength={40} invalid={!!errors.concept} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor de la compra" error={errors.total}>
          <MoneyInput autoFocus={simulate} value={total} onChange={(e) => setTotal(e.target.value)} invalid={!!errors.total} />
        </Field>
        <Field label="Número de cuotas" error={errors.months}>
          <TextInput inputMode="numeric" value={monthsText} onChange={(e) => setMonthsText(e.target.value)} maxLength={2} invalid={!!errors.months} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label="Plazos comunes">
        {COMMON_TERMS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setMonthsText(String(n))}
            className={`rounded-full px-3 py-1 text-xs font-bold ring-1 transition ${monthsText === String(n) ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink-2 ring-line'}`}
          >
            {n} meses
          </button>
        ))}
      </div>
      <Segmented
        ariaLabel="Intereses"
        value={withInterest}
        onChange={setWithInterest}
        options={[
          { value: 'no', label: 'Sin intereses' },
          { value: 'si', label: 'Con intereses' },
        ]}
      />
      {withInterest === 'si' && (
        <Field
          label="Interés anual (%)"
          error={errors.rate}
          hint={`Lo ves en tu estado de cuenta o pregúntalo antes de diferir. El tope del Banco Central para consumo es ${String(MAX_CONSUMER_RATE_PCT).replace('.', ',')} % anual.`}
        >
          <TextInput inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="16,5" invalid={!!errors.rate} />
        </Field>
      )}
      {withInterest === 'si' && r.ok && r.value > MAX_CONSUMER_RATE_PCT && (
        <p role="alert" className="rounded-xl bg-warn-soft p-2.5 text-xs font-semibold text-warn-ink">
          Esa tasa es mayor al tope del Banco Central ({String(MAX_CONSUMER_RATE_PCT).replace('.', ',')} % anual). Revisa tu estado de cuenta: si es correcta, puedes reclamar a
          tu banco o en la Superintendencia de Bancos.
        </p>
      )}

      {preview && (
        <div className="rounded-2xl bg-subtle p-3.5 text-sm">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="eyebrow">Cuota</p>
              <p className="num mt-0.5 font-extrabold">{formatMoney(preview.monthlyCents)}</p>
            </div>
            <div>
              <p className="eyebrow">Pagas en total</p>
              <p className="num mt-0.5 font-extrabold">{formatMoney(preview.totalPaidCents)}</p>
            </div>
            <div>
              <p className="eyebrow">Intereses</p>
              <p className={`num mt-0.5 font-extrabold ${preview.interestCents > 0 ? 'text-danger' : 'text-accent'}`}>{formatMoney(preview.interestCents)}</p>
            </div>
          </div>
          {preview.interestCents > 0 && t.ok && (
            <p className="mt-2 text-center text-xs text-muted">
              Pagarías {formatPercent(preview.interestCents / t.value)} más que si lo pagas de contado. Cálculo aproximado: tu banco te da el valor exacto.
            </p>
          )}
          {withInterest === 'no' && (
            <p className="mt-2 text-center text-xs text-muted">Sin intereses no pagas más, pero igual comprometes tus próximos {m.ok ? m.value : ''} meses.</p>
          )}
          {netCents > 0 && (
            <p className={`mt-3 rounded-xl p-2.5 text-xs font-semibold ${LEVEL_STYLE[levelAfter].box} ${LEVEL_STYLE[levelAfter].text}`}>
              En {monthLabel(impactMonth)} tus cuotas pasarían de {formatMoney(before)} a {formatMoney(after)}: {formatPercent(after / netCents)} de tu sueldo neto.{' '}
              {levelAfter === 'peligro' ? 'Es demasiado: mejor ahorra y compra de contado.' : levelAfter === 'cuidado' ? 'Piénsalo bien.' : 'Se ve manejable.'}
            </p>
          )}
          {category === 'necesidad' && m.ok && m.value > 3 && (
            <p className="mt-2 text-xs text-warn-ink">Ojo: diferir comida o servicios básicos a varios meses es una señal de alerta. Esas cuotas se suman a los gastos del mes siguiente.</p>
          )}
        </div>
      )}

      {!simulate && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Primera cuota" error={errors.first}>
              <TextInput type="month" value={first} onChange={(e) => setFirst(e.target.value)} invalid={!!errors.first} />
            </Field>
            <Field label="Día que te cobran" error={errors.day}>
              <TextInput inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} maxLength={2} invalid={!!errors.day} />
            </Field>
          </div>
          <Field label="Tarjeta o almacén (opcional)">
            <TextInput value={card} onChange={(e) => setCard(e.target.value)} placeholder="Visa Bolivariano, Comandato…" maxLength={30} />
          </Field>
          <div>
            <p className="mb-1 text-[12.5px] font-semibold text-ink-2">Categoría</p>
            <Segmented ariaLabel="Categoría" value={category} onChange={setCategory} options={categoryOptions} />
          </div>
          <p className="text-xs text-muted">
            Si tu tarjeta ya está en Deudas con todo su saldo, no hace falta registrar aquí sus diferidos: se contaría dos veces.
          </p>
          <Button type="submit" className="w-full">
            Registrar compra diferida
          </Button>
        </>
      )}
      {simulate && (
        <Button variant="secondary" className="w-full" onClick={onDone}>
          Listo
        </Button>
      )}
    </form>
  )
}

function InstallmentDetail({ item, onDone }: { item: Installment; onDone: () => void }) {
  const month = currentMonthKey()
  const st = installmentStatus(item, month)
  const cost = installmentCost(item.totalCents, item.months, item.ratePct)
  async function remove() {
    if (item.id === undefined) return
    if (!window.confirm(`¿Borrar "${item.concept}"? Las cuotas que ya se registraron se quedan en tu historial; las futuras se quitan.`)) return
    try {
      await deleteInstallment(db, item.id, todayISO())
      showToast('Compra diferida borrada')
      onDone()
    } catch (err) {
      toastError(err)
    }
  }
  const rows: [string, string][] = [
    ['Valor de la compra', formatMoney(item.totalCents)],
    ['Cuotas', `${item.months} · ${formatMoney(cost.monthlyCents)} al mes`],
    ['Interés', item.ratePct > 0 ? `${String(item.ratePct).replace('.', ',')} % anual · ${formatMoney(cost.interestCents)} en total` : 'Sin intereses'],
    ['Pagas en total', formatMoney(cost.totalPaidCents)],
    ['Primera cuota', monthLabel(item.firstMonth)],
    ['Última cuota', monthLabel(addMonths(item.firstMonth, item.months - 1))],
    ['Te faltan', `${st.remainingCount} ${st.remainingCount === 1 ? 'cuota' : 'cuotas'} · ${formatMoney(st.remainingCents)}`],
  ]
  if (item.card) rows.splice(1, 0, ['Tarjeta o almacén', item.card])
  return (
    <div className="space-y-4">
      <dl className="divide-y divide-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 py-2">
            <dt className="text-muted">{k}</dt>
            <dd className="num text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">Si lo terminaste de pagar antes (precancelaste), bórralo: las cuotas que ya pasaron se quedan en tu historial.</p>
      <Button variant="danger" className="w-full" onClick={remove}>
        Borrar compra diferida
      </Button>
    </div>
  )
}
