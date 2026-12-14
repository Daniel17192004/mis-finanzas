import { useState } from 'react'
import { db, type Settings } from '../db/schema'
import { updateSettings } from '../db/actions'
import type { AgentResult } from '../lib/investAgent'
import { buildPlan, type DropReaction, type Experience, type Horizon, type RiskAnswers, type RiskProfile } from '../lib/investPlan'
import { MARKET } from '../lib/market'
import { formatMoney } from '../lib/money'
import { Button, LinkButton, Segmented } from './ui'

const PROFILE_LABEL: Record<RiskProfile, string> = { conservador: 'Conservador', moderado: 'Moderado', arriesgado: 'Arriesgado' }

/** Pestaña "Plan" del agente: perfil de riesgo y en qué y dónde invertir. */
export function PlanTab({ r, settings }: { r: AgentResult; settings: Settings }) {
  const saved = settings.investProfile
  const [editing, setEditing] = useState(!saved)
  if (editing || !saved) {
    return (
      <RiskQuiz
        initial={saved}
        onDone={async (a) => {
          await updateSettings(db, { investProfile: a })
          setEditing(false)
        }}
        onCancel={saved ? () => setEditing(false) : undefined}
      />
    )
  }
  return <PlanView r={r} answers={saved} onEdit={() => setEditing(true)} />
}

function RiskQuiz({ initial, onDone, onCancel }: { initial?: RiskAnswers; onDone: (a: RiskAnswers) => void; onCancel?: () => void }) {
  const [horizon, setHorizon] = useState<Horizon | ''>(initial?.horizon ?? '')
  const [drop, setDrop] = useState<DropReaction | ''>(initial?.drop ?? '')
  const [experience, setExperience] = useState<Experience | ''>(initial?.experience ?? '')
  const ready = horizon && drop && experience
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">Como haría un asesor, primero tu perfil: 3 preguntas y te armo un plan con cuánto poner en cada inversión y en dónde.</p>
      <div>
        <p className="mb-1 text-[12.5px] font-semibold text-ink-2">¿Cuándo vas a necesitar este dinero?</p>
        <Segmented<Horizon | ''>
          ariaLabel="Cuándo lo necesitas"
          value={horizon}
          onChange={setHorizon}
          options={[
            { value: 'corto', label: '< 3 años' },
            { value: 'medio', label: '3 a 5 años' },
            { value: 'largo', label: '+ 5 años' },
          ]}
        />
      </div>
      <div>
        <p className="mb-1 text-[12.5px] font-semibold text-ink-2">Si tu inversión baja 20 % en un mes, ¿qué haces?</p>
        <Segmented<DropReaction | ''>
          ariaLabel="Si baja 20 %"
          value={drop}
          onChange={setDrop}
          options={[
            { value: 'vendo', label: 'Vendo' },
            { value: 'espero', label: 'Espero' },
            { value: 'compro', label: 'Compro más' },
          ]}
        />
      </div>
      <div>
        <p className="mb-1 text-[12.5px] font-semibold text-ink-2">¿Has invertido antes?</p>
        <Segmented<Experience | ''>
          ariaLabel="Experiencia"
          value={experience}
          onChange={setExperience}
          options={[
            { value: 'nada', label: 'Nunca' },
            { value: 'algo', label: 'Un poco' },
            { value: 'mucha', label: 'Bastante' },
          ]}
        />
      </div>
      <Button className="w-full" disabled={!ready} onClick={() => ready && onDone({ horizon, drop, experience })}>
        Ver mi plan
      </Button>
      {onCancel && (
        <Button variant="secondary" className="w-full" onClick={onCancel}>
          Cancelar
        </Button>
      )}
    </div>
  )
}

const RISK_BAR: Record<string, string> = { poliza: 'bg-accent', fondo: 'bg-[#8a9a4e]', tesoro: 'bg-[#b8a774]', bolsa: 'bg-[var(--wine)]' }

function PlanView({ r, answers, onEdit }: { r: AgentResult; answers: RiskAnswers; onEdit: () => void }) {
  const plan = buildPlan(answers, MARKET, r.verdict === 'invierte' ? r.monthlyCents : 0)
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-subtle/70 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">Tu perfil</p>
          <LinkButton onClick={onEdit}>Cambiar</LinkButton>
        </div>
        <p className="text-lg font-extrabold">{PROFILE_LABEL[plan.profile]}</p>
        <p className="mt-0.5 text-sm text-ink-2">{plan.profileText}</p>
      </div>

      {plan.example ? (
        <p className="rounded-2xl bg-warn-soft p-3.5 text-sm text-warn-ink">
          <strong>Todavía no te toca invertir:</strong> primero sigue lo que te dice el Análisis. Mientras, este es tu plan con un ejemplo de{' '}
          {formatMoney(plan.monthlyCents)} al mes, para cuando estés listo.
        </p>
      ) : (
        <p className="rounded-2xl bg-accent-soft p-3.5 text-sm text-accent-ink">
          <strong className="num">{formatMoney(plan.monthlyCents)} al mes</strong>, repartidos así:
        </p>
      )}

      <div className="flex h-3 overflow-hidden rounded-full" aria-hidden>
        {plan.buckets.map((b) => (
          <span key={b.id} className={RISK_BAR[b.id]} style={{ width: `${b.pct}%` }} />
        ))}
      </div>

      <ul className="space-y-2">
        {plan.buckets.map((b) => (
          <li key={b.id} className="rounded-xl bg-subtle/70 p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${RISK_BAR[b.id]}`} />
                <span className="font-bold">{b.title}</span>
              </span>
              <span className="num shrink-0 text-right font-extrabold">
                {formatMoney(b.monthlyCents)}
                <span className="block text-[11px] font-semibold text-muted">{b.pct} %</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-muted">Riesgo: {b.risk}</p>
            <p className="mt-1 text-ink-2">{b.why}</p>
            <p className="mt-2 text-xs font-bold uppercase tracking-wide text-muted">Dónde y en qué</p>
            <p className="text-ink-2">{b.where}</p>
            <ul className="mt-1 space-y-1">
              {b.products.map((p) => (
                <li key={p.name} className="rounded-lg bg-surface px-2.5 py-1.5">
                  <span className="font-semibold">
                    {p.name}
                    {p.ticker && <span className="ml-1.5 rounded bg-subtle px-1.5 py-0.5 font-mono text-[11px]">{p.ticker}</span>}
                  </span>
                  <span className="block text-xs text-ink-2">{p.detail}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-xs text-muted">Cuidado: {b.careful}</p>
          </li>
        ))}
      </ul>

      {plan.notes.length > 0 && (
        <div>
          <p className="eyebrow mb-1.5">Según el mercado de hoy</p>
          <ul className="space-y-2">
            {plan.notes.map((n) => (
              <li key={n} className="rounded-xl bg-subtle/70 p-3 text-sm text-ink-2">
                {n}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl bg-subtle/70 p-3 text-sm">
        <p className="font-bold">¿Y acciones sueltas (Apple, Tesla…)?</p>
        <p className="mt-0.5 text-ink-2">
          El agente no elige acciones sueltas: nadie sabe cuál empresa va a subir, y la mayoría de profesionales que lo intentan no le ganan al fondo de índice. Si
          quieres probar, que sea máximo el 5 % de lo que inviertes, con dinero que puedas perder.
        </p>
      </div>
      <div className="rounded-xl bg-subtle/70 p-3 text-sm">
        <p className="font-bold">Una vez al año</p>
        <p className="mt-0.5 text-ink-2">Revisa cuánto tienes en cada parte. Si una creció de más, pon tus próximos aportes en las que quedaron abajo hasta volver a los porcentajes.</p>
      </div>
    </div>
  )
}
