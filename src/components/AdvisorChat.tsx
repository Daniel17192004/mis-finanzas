import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { displayName } from '../lib/account'
import { db, type Settings } from '../db/schema'
import { useMonthData } from '../hooks/data'
import { useAgent } from '../hooks/invest'
import type { Diagnosis } from '../lib/advisor'
import { reply, SUGGESTIONS, type BrainAnswer, type BrainContext } from '../lib/advisorBrain'
import { computeNetIncome } from '../lib/income'
import { installmentStatus } from '../lib/installments'
import { monthInsights } from '../lib/insights'
import { currentMonthKey, monthLabel, prevMonth, todayISO } from '../lib/months'
import { debtOverview } from '../lib/summary'
import { useNav } from './navContext'
import { ChevronRight } from './icons'

type Msg = { id: number; from: 'yo' | 'asesor'; text: string; verdict?: BrainAnswer['verdict']; go?: BrainAnswer['go'] }

const VERDICT: Record<NonNullable<BrainAnswer['verdict']>, { label: string; cls: string }> = {
  si: { label: 'Bien', cls: 'bg-accent-soft text-accent-ink' },
  cuidado: { label: 'Con cuidado', cls: 'bg-warn-soft text-warn-ink' },
  no: { label: 'Mejor no', cls: 'bg-danger-soft text-danger-ink' },
}

// La conversación se mantiene mientras la app está abierta (solo en memoria, no se guarda).
let saved: Msg[] | null = null
let nextId = 1

/** Chat del asesor: preguntas libres (varias a la vez), respuestas con tus números. Sin internet y sin costo. */
export function AdvisorChat({ settings, diagnosis }: { settings: Settings; diagnosis: Diagnosis }) {
  const nav = useNav()
  const month = currentMonthKey()
  const data = useMonthData(month, settings)
  const prev = useMonthData(prevMonth(month), settings)
  const invest = useAgent(settings)
  const extra = useLiveQuery(async () => ({ debts: await db.debts.toArray(), goals: await db.goals.toArray(), installments: await db.installments.toArray() }), [])
  const name = displayName(settings.profile?.name)
  const [msgs, setMsgs] = useState<Msg[]>(
    () =>
      saved ?? [
        {
          id: nextId++,
          from: 'asesor',
          text: `Hola${name ? `, ${name}` : ''}. Pregúntame lo que quieras de tu dinero, con tus palabras y varias cosas a la vez. Por ejemplo: “¿cómo voy y cuánto gasté en comida?”`,
        },
      ],
  )
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    saved = msgs
    if (msgs.length > 1 || thinking) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [msgs, thinking])

  if (!data || !prev || !extra) return null
  const today = todayISO()
  const active = extra.debts.filter((d) => d.balanceCents > 0).map((d) => ({ ...d, id: d.id! }))
  const ov = debtOverview(active, settings.debtExtraCents, month)
  const income = computeNetIncome(settings.income.grossCents, settings.income.deductions)
  const ctx: BrainContext = {
    summary: data.summary,
    diagnosis,
    freedomText: ov.freedomMonth ? monthLabel(ov.freedomMonth) : null,
    debtCount: active.length,
    name,
    today,
    month,
    expenses: data.expenses,
    prevExpenses: prev.expenses,
    goals: extra.goals,
    debts: active,
    installments: extra.installments.map((p) => ({ concept: p.concept, ...installmentStatus(p, month) })),
    emergencySavedCents: settings.emergencySavedCents,
    invest: invest ? { verdict: invest.verdict, headline: invest.headline, summary: invest.summary, monthlyCents: invest.monthlyCents } : undefined,
    grossCents: income.grossCents,
    deductionsCents: income.deductionsCents,
    daysLeft: monthInsights(data.expenses, month, today).daysLeft,
  }

  function ask(question: string) {
    const q = question.trim()
    if (!q || thinking) return
    const answers = reply(q.slice(0, 500), ctx)
    setMsgs((m) => [...m, { id: nextId++, from: 'yo', text: q }])
    setText('')
    setThinking(true)
    // Una pausa corta para que se sienta como una conversación.
    setTimeout(() => {
      setMsgs((m) => [...m, ...answers.map((a) => ({ id: nextId++, from: 'asesor' as const, ...a }))])
      setThinking(false)
    }, 450)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    ask(text)
  }

  const fresh = msgs.length === 1

  return (
    <div className="space-y-4">
      <ul className="space-y-3" aria-live="polite">
        {msgs.map((m) => (
          <li key={m.id} className={`flex ${m.from === 'yo' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`animate-rise max-w-[86%] rounded-[20px] px-4 py-3 text-[15px] leading-relaxed ${
                m.from === 'yo' ? 'rounded-br-lg bg-primary text-on-primary' : 'rounded-bl-lg bg-subtle text-ink'
              }`}
            >
              {m.verdict && <span className={`mb-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${VERDICT[m.verdict].cls}`}>{VERDICT[m.verdict].label}</span>}
              <p className="whitespace-pre-line">{m.text}</p>
              {m.go && (
                <button
                  type="button"
                  onClick={() => (m.go!.sub ? nav.open(m.go!.sub, m.go!.tab) : nav.goTo(m.go!.tab))}
                  className="mt-2.5 inline-flex items-center gap-0.5 rounded-full bg-surface px-3 py-1.5 text-[13px] font-bold text-accent ring-1 ring-line transition active:scale-95"
                >
                  {m.go.label}
                  <ChevronRight width={15} height={15} strokeWidth={2.4} />
                </button>
              )}
            </div>
          </li>
        ))}
        {thinking && (
          <li className="flex justify-start" aria-label="El asesor está escribiendo">
            <div className="flex gap-1 rounded-[20px] rounded-bl-lg bg-subtle px-4 py-4">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-muted/70" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </div>
          </li>
        )}
      </ul>

      <form onSubmit={submit} className="flex items-end gap-2 rounded-[22px] bg-subtle p-1.5 ring-1 ring-line focus-within:ring-accent/60">
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              ask(text)
            }
          }}
          rows={1}
          maxLength={500}
          enterKeyHint="send"
          placeholder="Escribe tu pregunta…"
          aria-label="Escribe tu pregunta al asesor"
          className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] leading-snug text-ink outline-none placeholder:text-muted [field-sizing:content]"
        />
        <button
          type="submit"
          disabled={!text.trim() || thinking}
          aria-label="Enviar pregunta"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition active:scale-95 disabled:opacity-40 dark:text-bg"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </form>
      <div ref={endRef} />

      <div>
        <p className="eyebrow mb-2 px-1">{fresh ? 'Prueba con' : 'Más preguntas'}</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              disabled={thinking}
              className="rounded-full bg-surface px-3.5 py-2 text-sm font-semibold text-ink-2 ring-1 ring-line transition active:scale-95 active:bg-subtle"
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
