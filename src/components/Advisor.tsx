import { HEALTH_LABEL, type AdvisorStep, type Diagnosis, type HealthLevel } from '../lib/advisor'
import { formatMoney, formatPercent } from '../lib/money'
import { AlertOctagon, AlertTriangle, CheckCircle } from './icons'

const LEVEL_STYLE: Record<HealthLevel, { text: string; stroke: string; soft: string }> = {
  solida: { text: 'text-accent', stroke: 'var(--accent)', soft: 'bg-accent-soft text-accent-ink' },
  estable: { text: 'text-accent', stroke: 'var(--accent)', soft: 'bg-accent-soft text-accent-ink' },
  riesgo: { text: 'text-warn', stroke: 'var(--warn)', soft: 'bg-warn-soft text-warn-ink' },
  critica: { text: 'text-danger', stroke: 'var(--danger)', soft: 'bg-danger-soft text-danger-ink' },
}

const PRIORITY_STYLE: Record<AdvisorStep['priority'], { label: string; cls: string; Icon: typeof CheckCircle }> = {
  urgente: { label: 'Urgente', cls: 'bg-danger-soft text-danger-ink', Icon: AlertOctagon },
  importante: { label: 'Importante', cls: 'bg-warn-soft text-warn-ink', Icon: AlertTriangle },
  siguiente: { label: 'Después', cls: 'bg-accent-soft text-accent-ink', Icon: CheckCircle },
}

/** Anillo con el puntaje de salud financiera (0-100). */
export function ScoreRing({ score, level, size = 76 }: { score: number; level: HealthLevel; size?: number }) {
  const r = 30
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Salud financiera ${score} de 100: ${HEALTH_LABEL[level]}`}>
      <svg viewBox="0 0 72 72" width={size} height={size} className="-rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="var(--line)" strokeWidth="7" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke={LEVEL_STYLE[level].stroke}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${(c * score) / 100} ${c}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      <span className="num absolute inset-0 flex items-center justify-center text-xl font-extrabold">{score}</span>
    </div>
  )
}

export function ScoreHeader({ d }: { d: Diagnosis }) {
  return (
    <div className="flex items-center gap-4">
      <ScoreRing score={d.score} level={d.level} />
      <div>
        <p className="text-xs font-semibold text-muted">Salud financiera</p>
        <p className={`text-2xl font-extrabold tracking-tight ${LEVEL_STYLE[d.level].text}`}>{HEALTH_LABEL[d.level]}</p>
        <p className="text-sm text-muted">{d.steps.filter((s) => s.priority === 'urgente').length > 0 ? 'Hay cosas urgentes por resolver.' : 'Sigue tu plan paso a paso.'}</p>
      </div>
    </div>
  )
}

export function StepItem({ step, n }: { step: AdvisorStep; n: number }) {
  const p = PRIORITY_STYLE[step.priority]
  return (
    <li className="flex gap-3.5 py-3.5">
      <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-on-primary">{n}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold text-ink">{step.title}</p>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${p.cls}`}>
            <p.Icon width={12} height={12} strokeWidth={2.4} />
            {p.label}
          </span>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">{step.detail}</p>
      </div>
    </li>
  )
}

/** Informe completo del asesor: puntaje, indicadores y plan paso a paso. */
export function AdvisorReport({ d }: { d: Diagnosis }) {
  const coverage = d.emergencyCoverageMonths
  return (
    <div className="space-y-5">
      <ScoreHeader d={d} />
      <div className="grid grid-cols-3 gap-2">
        <Metric label="Te queda libre" value={formatMoney(d.freeCents)} bad={d.freeCents < 0} hint="al mes" />
        <Metric label="Cuotas / ingreso" value={formatPercent(d.debtRatio)} bad={d.debtRatio > 0.36} hint="sano: < 36 %" />
        <Metric
          label="Fondo cubre"
          value={`${coverage >= 10 ? Math.floor(coverage) : coverage.toFixed(1).replace('.', ',')} m`}
          bad={coverage < 1}
          hint={`meta: ${d.recommendedEmergencyMonths} meses`}
        />
      </div>
      {(d.suggestedDebtExtraCents > 0 || d.suggestedSavingCents > 0) && (
        <div className="rounded-2xl bg-subtle p-4 text-sm">
          <p className="font-bold text-ink">Reparto sugerido de cada mes</p>
          <ul className="num mt-2 space-y-1 text-ink-2">
            {d.suggestedDebtExtraCents > 0 && (
              <li className="flex justify-between">
                <span>Extra para deudas</span>
                <span className="font-bold text-ink">{formatMoney(d.suggestedDebtExtraCents)}</span>
              </li>
            )}
            {d.suggestedSavingCents > 0 && (
              <li className="flex justify-between">
                <span>Ahorro</span>
                <span className="font-bold text-ink">{formatMoney(d.suggestedSavingCents)}</span>
              </li>
            )}
            <li className="flex justify-between">
              <span>Para el día a día</span>
              <span className="font-bold text-ink">{formatMoney(Math.max(0, d.freeCents - d.suggestedDebtExtraCents - d.suggestedSavingCents))}</span>
            </li>
          </ul>
        </div>
      )}
      <div>
        <p className="text-[17px] font-bold tracking-tight">Tu plan paso a paso</p>
        <ol className="divide-y divide-line">
          {d.steps.map((s, i) => (
            <StepItem key={s.id} step={s} n={i + 1} />
          ))}
        </ol>
      </div>
    </div>
  )
}

function Metric({ label, value, hint, bad }: { label: string; value: string; hint: string; bad?: boolean }) {
  return (
    <div className="rounded-2xl bg-subtle px-3 py-3">
      <p className="text-[11px] font-semibold text-muted">{label}</p>
      <p className={`num mt-0.5 text-lg font-extrabold ${bad ? 'text-danger' : 'text-ink'}`}>{value}</p>
      <p className="text-[11px] text-faint">{hint}</p>
    </div>
  )
}
