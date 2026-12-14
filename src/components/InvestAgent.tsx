import { useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Settings } from '../db/schema'
import { useDiagnosis } from '../hooks/advisor'
import { analyzeInvestment, futureValue, SCAM_CHECKS, type AgentResult, type Signal, type Tone, type Verdict } from '../lib/investAgent'
import { INVEST_APPS, MARKET } from '../lib/market'
import { committedByMonth, cuotaLevel } from '../lib/installments'
import { computeNetIncome } from '../lib/income'
import { formatMoney, parseMoney } from '../lib/money'
import { currentMonthKey, todayISO } from '../lib/months'
import { Button, Card, Field, MoneyInput, SectionTitle, Segmented, TextInput } from './ui'
import { Sheet } from './Sheet'
import { PlanTab } from './InvestPlan'

const VERDICT_STYLE: Record<Verdict, { box: string; label: string }> = {
  invierte: { box: 'bg-accent-soft text-accent-ink', label: 'Puedes invertir' },
  espera: { box: 'bg-warn-soft text-warn-ink', label: 'Espera' },
  primero: { box: 'bg-danger-soft text-danger-ink', label: 'Todavía no' },
}

const TONE_DOT: Record<Tone, string> = { bien: 'bg-accent', atento: 'bg-warn', mal: 'bg-danger' }

const FECHA = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Junta lo que el agente necesita saber de ti. */
function useAgent(settings: Settings): AgentResult | undefined {
  const diagnosis = useDiagnosis(settings)
  const data = useLiveQuery(async () => ({ debts: await db.debts.toArray(), installments: await db.installments.toArray() }), [])
  if (!diagnosis || !data) return undefined
  const net = computeNetIncome(settings.income.grossCents, settings.income.deductions).netCents
  const cuotas = committedByMonth(data.installments, currentMonthKey(), 1)[0].cents
  return analyzeInvestment(
    {
      emergencyMonths: diagnosis.emergencyCoverageMonths,
      recommendedMonths: diagnosis.recommendedEmergencyMonths,
      debts: data.debts.map((d) => ({ creditor: d.creditor, balanceCents: d.balanceCents, annualRatePct: d.annualRatePct })),
      cuotas: cuotaLevel(cuotas, net),
      freeCents: diagnosis.freeCents - cuotas,
    },
    MARKET,
    todayISO(),
  )
}

/** Tarjeta del agente de inversión (en Plan) que abre el análisis completo. */
export function InvestAgentCard({ settings }: { settings: Settings }) {
  const r = useAgent(settings)
  const [open, setOpen] = useState(false)
  if (!r) return null
  const v = VERDICT_STYLE[r.verdict]
  return (
    <Card>
      <SectionTitle subtitle={`Analiza tu situación y el mercado de Ecuador y del mundo · datos al ${FECHA(MARKET.asOf)}`}>Tu agente de inversión</SectionTitle>
      <div className={`rounded-2xl p-3.5 ${v.box}`}>
        <p className="eyebrow !text-current opacity-80">{v.label}</p>
        <p className="mt-1 font-bold">{r.headline}</p>
        <p className="mt-1 text-sm opacity-90">{r.summary}</p>
      </div>
      <Button variant="secondary" className="mt-3 w-full" onClick={() => setOpen(true)}>
        Ver análisis, aprender y dónde invertir
      </Button>
      {open && (
        <Sheet title="Tu agente de inversión" onClose={() => setOpen(false)}>
          <InvestPanel r={r} settings={settings} />
        </Sheet>
      )}
    </Card>
  )
}

type PanelTab = 'analisis' | 'plan' | 'aprende' | 'apps' | 'estafa'

function InvestPanel({ r, settings }: { r: AgentResult; settings: Settings }) {
  const [tab, setTab] = useState<PanelTab>('analisis')
  return (
    <div className="space-y-4">
      <Segmented
        ariaLabel="Sección"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'analisis', label: 'Análisis' },
          { value: 'plan', label: 'Plan' },
          { value: 'aprende', label: 'Aprende' },
          { value: 'apps', label: 'Apps' },
          { value: 'estafa', label: '¿Estafa?' },
        ]}
      />
      {tab === 'analisis' && <Analysis r={r} />}
      {tab === 'plan' && <PlanTab r={r} settings={settings} />}
      {tab === 'aprende' && <Learn />}
      {tab === 'apps' && <Apps />}
      {tab === 'estafa' && <ScamCheck />}
      <p className="text-[11px] leading-snug text-muted">
        Olivo es educativo: no es una asesoría de inversiones regulada, no vende productos y no recibe comisiones. Nadie puede predecir el mercado; toda inversión
        (menos los depósitos asegurados) puede perder valor.
      </p>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-1.5">{title}</p>
      <ul className="space-y-2">{children}</ul>
    </div>
  )
}

function SignalRow({ s }: { s: Signal }) {
  return (
    <li className="flex gap-2.5 rounded-xl bg-subtle/70 p-3">
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[s.tone]}`} aria-label={s.tone === 'bien' ? 'Favorable' : s.tone === 'atento' ? 'Atención' : 'Desfavorable'} />
      <span>
        <span className="block text-sm font-bold">{s.title}</span>
        <span className="mt-0.5 block text-[13px] text-ink-2">{s.detail}</span>
      </span>
    </li>
  )
}

function Analysis({ r }: { r: AgentResult }) {
  const v = VERDICT_STYLE[r.verdict]
  const by = (scope: Signal['scope']) => r.signals.filter((s) => s.scope === scope)
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl p-3.5 ${v.box}`}>
        <p className="font-bold">{r.headline}</p>
        <p className="mt-1 text-sm">{r.summary}</p>
        {r.monthlyCents > 0 && <p className="num mt-2 text-sm font-bold">Podrías destinar hasta {formatMoney(r.monthlyCents)} al mes (la mitad de lo que te sobra).</p>}
      </div>
      {r.ideas.length > 0 && (
        <Group title="Qué hacer según cuándo necesitas el dinero">
          {r.ideas.map((i) => (
            <li key={i.horizon} className="rounded-xl bg-subtle/70 p-3 text-sm">
              <span className="block font-bold">{i.horizon}</span>
              <span className="text-ink-2">{i.text}</span>
            </li>
          ))}
        </Group>
      )}
      <Group title="Tú">{by('tú').map((s) => <SignalRow key={s.id} s={s} />)}</Group>
      <Group title="Ecuador">{by('ecuador').map((s) => <SignalRow key={s.id} s={s} />)}</Group>
      <Group title="Mundo">{by('mundo').map((s) => <SignalRow key={s.id} s={s} />)}</Group>
      <details className="rounded-xl bg-subtle/70 p-3 text-xs text-muted">
        <summary className="cursor-pointer font-semibold">Datos al {FECHA(MARKET.asOf)} · fuentes</summary>
        <ul className="mt-2 space-y-1">
          {MARKET.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        {r.stale && <p className="mt-2 font-semibold text-warn-ink">Estos datos tienen más de 2 meses: actualiza la app.</p>}
      </details>
    </div>
  )
}

const STEPS = [
  ['1. Fondo de emergencia', '3 a 6 meses de gastos esenciales, en un lugar seguro y fácil de sacar.'],
  ['2. Deudas caras', 'Si una deuda te cobra más de lo que ganarías invirtiendo, pagarla es tu mejor inversión.'],
  ['3. Metas cercanas', 'Lo que necesitas en 1 a 3 años va en pólizas o fondos de bajo riesgo.'],
  ['4. Largo plazo', 'Lo que no tocarás en 5 años o más puede ir a la bolsa, de a poco y bien repartido.'],
]

const OPTIONS: [string, string, string][] = [
  ['Cuenta de ahorro', 'Muy bajo', 'Para tu fondo de emergencia. Rinde poco, pero sacas el dinero cuando quieras.'],
  ['Póliza a plazo fijo', 'Bajo', `Dejas el dinero un tiempo fijo a una tasa fija (a 1 año, cerca de ${MARKET.ecuador.longDepositPct.toString().replace('.', ',')} %). Asegurada por COSEDE hasta $32.000 por banco.`],
  ['Ahorro programado', 'Bajo', 'Como la Cuenta Más: el banco te debita cada mes y te paga interés. Ideal para metas.'],
  ['Fondos de inversión', 'Bajo a medio', 'Profesionales invierten por ti. Hay de renta fija (más estables) y variable. No los cubre COSEDE.'],
  ['Bonos del Tesoro de EE.UU.', 'Bajo', `De lo más seguro del mundo (a 1 año, cerca de ${MARKET.world.treasury1yPct.toString().replace('.', ',')} %). Se compran con un bróker.`],
  ['Fondos de índice (ETFs)', 'Medio a alto', 'Compras un pedacito de cientos de empresas a la vez. Suben y bajan; a largo plazo históricamente han crecido. Mínimo 5 años.'],
  ['Acciones sueltas o cripto', 'Alto / muy alto', 'Pueden caer mucho. Solo con dinero que puedas perder, y nunca como primera inversión.'],
]

function Learn() {
  const [initial, setInitial] = useState('0')
  const [monthly, setMonthly] = useState('50')
  const [rate, setRate] = useState(String(MARKET.ecuador.longDepositPct).replace('.', ','))
  const [years, setYears] = useState('5')
  const i0 = parseMoney(initial) ?? 0
  const m = parseMoney(monthly) ?? 0
  const rt = Number(rate.replace(',', '.'))
  const y = Number(years)
  const ok = Number.isFinite(rt) && rt >= 0 && rt <= 50 && Number.isFinite(y) && y > 0 && y <= 50
  const fv = ok ? futureValue(i0, m, rt, y) : null
  return (
    <div className="space-y-4">
      <Group title="El orden correcto">
        {STEPS.map(([t, d]) => (
          <li key={t} className="rounded-xl bg-subtle/70 p-3 text-sm">
            <span className="block font-bold">{t}</span>
            <span className="text-ink-2">{d}</span>
          </li>
        ))}
      </Group>
      <Group title="Opciones, de menos a más riesgo">
        {OPTIONS.map(([t, risk, d]) => (
          <li key={t} className="rounded-xl bg-subtle/70 p-3 text-sm">
            <span className="flex justify-between gap-2">
              <span className="font-bold">{t}</span>
              <span className="shrink-0 text-xs font-semibold text-muted">Riesgo: {risk}</span>
            </span>
            <span className="text-ink-2">{d}</span>
          </li>
        ))}
      </Group>
      <div className="rounded-2xl bg-subtle/70 p-3.5">
        <p className="mb-3 font-bold">Calculadora: ¿cuánto tendrías?</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Para empezar">
            <MoneyInput value={initial} onChange={(e) => setInitial(e.target.value)} />
          </Field>
          <Field label="Cada mes">
            <MoneyInput value={monthly} onChange={(e) => setMonthly(e.target.value)} />
          </Field>
          <Field label="Rendimiento anual (%)">
            <TextInput inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
          <Field label="Años">
            <TextInput inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} maxLength={2} />
          </Field>
        </div>
        {fv ? (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="eyebrow">Tendrías</p>
              <p className="num font-extrabold text-accent">{formatMoney(fv.totalCents)}</p>
            </div>
            <div>
              <p className="eyebrow">Pusiste</p>
              <p className="num font-extrabold">{formatMoney(fv.contributedCents)}</p>
            </div>
            <div>
              <p className="eyebrow">Ganaste</p>
              <p className="num font-extrabold">{formatMoney(fv.gainCents)}</p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-danger">Revisa el rendimiento (0 a 50 %) y los años (1 a 50).</p>
        )}
        <p className="mt-2 text-[11px] text-muted">Es un ejemplo con un rendimiento fijo. En la bolsa el rendimiento cambia cada año y puede ser negativo.</p>
      </div>
    </div>
  )
}

function Apps() {
  const local = INVEST_APPS.filter((a) => a.where === 'ecuador')
  const world = INVEST_APPS.filter((a) => a.where === 'mundo')
  const row = (a: (typeof INVEST_APPS)[number]) => (
    <li key={a.name} className="rounded-xl bg-subtle/70 p-3 text-sm">
      <span className="flex items-center justify-between gap-2">
        <span className="font-bold">{a.name}</span>
        {a.doesItForYou && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-ink">Invierte por ti</span>}
      </span>
      <span className="mt-0.5 block text-ink-2">{a.what}</span>
      <span className="mt-1 block text-xs text-muted">Antes de entrar: {a.careful}</span>
      {a.url && (
        <a href={a.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-semibold text-accent underline">
          Ver sitio oficial
        </a>
      )}
    </li>
  )
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">
        Para que alguien invierta por ti, lo más sencillo en Ecuador son los <strong>fondos de inversión</strong>: profesionales manejan el dinero y puedes poner un aporte
        automático cada mes. Olivo no puede invertir por ti ni conectarse a tu cuenta: eso solo lo pueden hacer entidades autorizadas.
      </p>
      <Group title="En Ecuador (fondos regulados)">{local.map(row)}</Group>
      <Group title="Para invertir en el mundo">{world.map(row)}</Group>
      <p className="text-xs text-muted">
        Antes de abrir una cuenta, confirma que la entidad esté registrada en la Superintendencia de Compañías, Valores y Seguros (Ecuador) o en el regulador de su
        país, y lee los costos. Revisado en diciembre de 2026; Olivo no recibe comisión de ninguna.
      </p>
    </div>
  )
}

function ScamCheck() {
  const [marked, setMarked] = useState<boolean[]>(() => SCAM_CHECKS.map(() => false))
  const any = marked.some(Boolean)
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">¿Te ofrecieron una “inversión”? Marca lo que se cumpla:</p>
      <ul className="space-y-2">
        {SCAM_CHECKS.map((q, i) => (
          <li key={q}>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-subtle/70 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--danger)]"
                checked={marked[i]}
                onChange={(e) => setMarked((m) => m.map((v, j) => (j === i ? e.target.checked : v)))}
              />
              {q}
            </label>
          </li>
        ))}
      </ul>
      <p className={`rounded-2xl p-3.5 text-sm font-bold ${any ? 'bg-danger-soft text-danger-ink' : 'bg-accent-soft text-accent-ink'}`}>
        {any
          ? 'NO inviertas. Tiene señales de estafa o pirámide. Si ya entregaste dinero, denuncia en la Fiscalía y en la Superintendencia de Compañías.'
          : 'Ninguna señal marcada. Aun así, verifica que esté registrada y lee el contrato antes de entregar dinero.'}
      </p>
    </div>
  )
}
