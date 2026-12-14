import { useEffect, useRef, useState, type FormEvent } from 'react'
import { displayName } from '../lib/account'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings } from '../db/schema'
import { useMonthData } from '../hooks/data'
import type { Diagnosis } from '../lib/advisor'
import { answer, canAfford, TOPIC_QUESTION, type Answer, type Topic } from '../lib/advisorChat'
import { formatMoney } from '../lib/money'
import { currentMonthKey, monthLabel } from '../lib/months'
import { debtOverview } from '../lib/summary'
import { validateAmount } from '../lib/validation'
import { MoneyInput } from './ui'

type Msg = { from: 'yo' | 'asesor'; text: string; verdict?: Answer['verdict'] }

const VERDICT: Record<NonNullable<Answer['verdict']>, { label: string; cls: string }> = {
  si: { label: 'Bien', cls: 'bg-accent-soft text-accent-ink' },
  cuidado: { label: 'Con cuidado', cls: 'bg-warn-soft text-warn-ink' },
  no: { label: 'Mejor no', cls: 'bg-danger-soft text-danger-ink' },
}

/** Chat del asesor: responde con tus números, sin internet y sin costo. */
export function AdvisorChat({ settings, diagnosis }: { settings: Settings; diagnosis: Diagnosis }) {
  const month = currentMonthKey()
  const data = useMonthData(month, settings)
  const debts = useLiveQuery(() => db.debts.toArray(), [])
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      from: 'asesor',
      text: `Hola${settings.profile?.name?.trim() ? `, ${displayName(settings.profile.name)}` : ''}. Pregúntame lo que quieras de esta lista, o escribe el precio de algo y te digo si te alcanza.`,
    },
  ])
  const [price, setPrice] = useState('')
  const [error, setError] = useState<string>()
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (msgs.length > 1) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [msgs])

  if (!data || !debts) return null
  const active = debts.filter((d) => d.balanceCents > 0).map((d) => ({ ...d, id: d.id! }))
  const ov = debtOverview(active, settings.debtExtraCents, month)
  const ctx = {
    summary: data.summary,
    diagnosis,
    freedomText: ov.freedomMonth ? monthLabel(ov.freedomMonth) : null,
    debtCount: active.length,
  }

  const ask = (question: string, a: Answer) => setMsgs((m) => [...m, { from: 'yo', text: question }, { from: 'asesor', ...a }])

  function submit(e: FormEvent) {
    e.preventDefault()
    const v = validateAmount(price, { label: 'El precio' })
    if (!v.ok) return setError(v.error)
    setError(undefined)
    ask(`¿Me alcanza para algo de ${formatMoney(v.value)}?`, canAfford(v.value, ctx))
    setPrice('')
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-3" aria-live="polite">
        {msgs.map((m, i) => (
          <li key={i} className={`flex ${m.from === 'yo' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`animate-rise max-w-[85%] rounded-[20px] px-4 py-3 text-[15px] leading-relaxed ${
                m.from === 'yo' ? 'rounded-br-lg bg-primary text-on-primary' : 'rounded-bl-lg bg-subtle text-ink'
              }`}
            >
              {m.verdict && <span className={`mb-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${VERDICT[m.verdict].cls}`}>{VERDICT[m.verdict].label}</span>}
              <p>{m.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <div ref={endRef} />

      <form onSubmit={submit} noValidate className="rounded-[20px] bg-subtle p-3">
        <p className="px-1 pb-2 text-sm font-bold">¿Me alcanza para…?</p>
        <div className="flex gap-2">
          <div className="flex-1">
            <MoneyInput value={price} onChange={(e) => setPrice(e.target.value)} invalid={!!error} aria-label="Precio de lo que quieres comprar" />
          </div>
          <button type="submit" className="min-h-12 rounded-2xl bg-accent px-4 font-bold text-white active:scale-95 dark:text-bg">
            Preguntar
          </button>
        </div>
        {error && (
          <p role="alert" className="px-1 pt-1.5 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
      </form>

      <div className="flex flex-wrap gap-2">
        {(Object.keys(TOPIC_QUESTION) as Topic[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => ask(TOPIC_QUESTION[t], answer(t, ctx))}
            className="rounded-full bg-surface px-3.5 py-2 text-sm font-semibold text-ink-2 ring-1 ring-line active:scale-95 active:bg-subtle"
          >
            {TOPIC_QUESTION[t]}
          </button>
        ))}
      </div>
    </div>
  )
}
