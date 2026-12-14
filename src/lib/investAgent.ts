import { daysBetween, type MarketSnapshot } from './market'

/**
 * Agente de inversión (basado en reglas, sin IA de pago y sin recomendar productos concretos).
 * 1) Revisa si TÚ estás listo (fondo de emergencia, deudas caras, cuotas, sobrante del mes).
 * 2) Lee el mercado de Ecuador y del mundo y dice qué favorece y qué no.
 * 3) Da un veredicto: "primero", "espera" o "invierte", con el porqué.
 * Nadie puede predecir el mercado: el agente no promete ganancias ni "momentos perfectos".
 */

export type Tone = 'bien' | 'atento' | 'mal'

export interface Signal {
  id: string
  scope: 'tú' | 'ecuador' | 'mundo'
  tone: Tone
  title: string
  detail: string
}

export type Verdict = 'primero' | 'espera' | 'invierte'

export interface AgentResult {
  verdict: Verdict
  headline: string
  summary: string
  signals: Signal[]
  /** Pasos o ideas concretas según el plazo en que necesitarás el dinero. */
  ideas: { horizon: string; text: string }[]
  /** Hasta cuánto al mes podrías invertir sin desordenar tu presupuesto (0 si no conviene). */
  monthlyCents: number
  stale: boolean
}

export interface PersonalInput {
  /** Meses de gastos esenciales cubiertos por el fondo y meses recomendados. */
  emergencyMonths: number
  recommendedMonths: number
  /** Deudas con su tasa anual y saldo. */
  debts: { creditor: string; balanceCents: number; annualRatePct: number }[]
  /** Nivel del peso de las cuotas diferidas este mes. */
  cuotas: 'ok' | 'cuidado' | 'peligro'
  /** Lo que sobra al mes después de gastos fijos y cuotas mínimas (del asesor). */
  freeCents: number
}

const pct = (n: number) => `${n.toFixed(2).replace('.', ',').replace(/,00$/, '')} %`

export function analyzeInvestment(p: PersonalInput, m: MarketSnapshot, today: string): AgentResult {
  const signals: Signal[] = []
  const stale = daysBetween(m.asOf, today) > 60

  // ---------- 1) Tu situación ----------
  const bestSafe = Math.max(m.ecuador.longDepositPct, m.world.treasury1yPct)
  const expensive = p.debts.filter((d) => d.balanceCents > 0 && d.annualRatePct > bestSafe).sort((a, b) => b.annualRatePct - a.annualRatePct)
  const fundOk = p.emergencyMonths >= p.recommendedMonths
  if (expensive.length > 0) {
    const d = expensive[0]
    signals.push({
      id: 'deuda',
      scope: 'tú',
      tone: 'mal',
      title: `Tu deuda con ${d.creditor} te cobra ${pct(d.annualRatePct)}`,
      detail: `Pagarla es como una inversión segura que rinde ${pct(d.annualRatePct)}. Ninguna inversión sin riesgo te paga eso (la mejor ronda el ${pct(bestSafe)}).`,
    })
  } else {
    signals.push({ id: 'deuda', scope: 'tú', tone: 'bien', title: 'No tienes deudas caras', detail: 'Ninguna de tus deudas cobra más de lo que rinde una inversión segura.' })
  }
  signals.push(
    fundOk
      ? { id: 'fondo', scope: 'tú', tone: 'bien', title: 'Tu fondo de emergencia está completo', detail: `Cubre ${p.emergencyMonths.toFixed(1).replace('.', ',')} meses de gastos esenciales.` }
      : {
          id: 'fondo',
          scope: 'tú',
          tone: 'mal',
          title: 'Tu fondo de emergencia no está completo',
          detail: `Cubre ${p.emergencyMonths.toFixed(1).replace('.', ',')} de ${p.recommendedMonths} meses. Sin él, una emergencia te obligaría a vender tu inversión en mal momento o a endeudarte.`,
        },
  )
  if (p.cuotas !== 'ok') {
    signals.push({
      id: 'cuotas',
      scope: 'tú',
      tone: p.cuotas === 'peligro' ? 'mal' : 'atento',
      title: p.cuotas === 'peligro' ? 'Tus cuotas diferidas pesan demasiado' : 'Tus cuotas diferidas pesan bastante',
      detail: 'Termina de pagar algunos diferidos antes de comprometer dinero en inversiones.',
    })
  }
  signals.push(
    p.freeCents > 0
      ? { id: 'sobra', scope: 'tú', tone: 'bien', title: 'Te sobra dinero cada mes', detail: 'Después de tus gastos fijos y cuotas mínimas te queda un margen para ahorrar o invertir.' }
      : { id: 'sobra', scope: 'tú', tone: 'mal', title: 'No te sobra dinero al mes', detail: 'Tus gastos fijos y cuotas se llevan todo tu ingreso. Primero hay que liberar espacio en tu presupuesto.' },
  )

  // ---------- 2) Ecuador ----------
  const e = m.ecuador
  const realLong = e.longDepositPct - e.inflationPct
  signals.push(
    realLong > 0
      ? {
          id: 'real',
          scope: 'ecuador',
          tone: realLong >= 2 ? 'bien' : 'atento',
          title: `Las pólizas a 1 año le ganan a la inflación`,
          detail: `Pagan alrededor de ${pct(e.longDepositPct)} y la inflación está en ${pct(e.inflationPct)}: tu dinero crece de verdad cerca de ${pct(realLong)} al año.`,
        }
      : {
          id: 'real',
          scope: 'ecuador',
          tone: 'mal',
          title: 'Las pólizas no le ganan a la inflación',
          detail: `Pagan ${pct(e.longDepositPct)} y la inflación está en ${pct(e.inflationPct)}: tu dinero pierde valor aunque crezca.`,
        },
  )
  const curve = e.longDepositPct - e.shortDepositPct
  if (curve >= 1) {
    signals.push({
      id: 'plazo',
      scope: 'ecuador',
      tone: 'bien',
      title: 'Los plazos largos pagan bastante más',
      detail: `A 1 año pagan cerca de ${pct(e.longDepositPct)}; a 30–60 días, ${pct(e.shortDepositPct)}. Si no vas a necesitar el dinero en un año, el plazo largo rinde más.`,
    })
  }
  const riskTone: Tone = e.countryRisk < 500 ? 'bien' : e.countryRisk <= 1000 ? 'atento' : 'mal'
  const riskTrend = e.countryRisk < e.countryRiskPrev ? 'y bajando' : e.countryRisk > e.countryRiskPrev ? 'y subiendo' : 'y estable'
  signals.push({
    id: 'riesgo',
    scope: 'ecuador',
    tone: riskTone,
    title: `Riesgo país ${riskTone === 'bien' ? 'bajo' : riskTone === 'atento' ? 'moderado' : 'alto'} (${e.countryRisk} puntos) ${riskTrend}`,
    detail:
      riskTone === 'mal'
        ? `Hay más incertidumbre: no pongas más de $${e.depositInsuranceUsd.toLocaleString('es-EC')} en un mismo banco (lo que cubre el seguro COSEDE) y prefiere entidades grandes.`
        : `El sistema se ve estable. Igual, no pases de $${e.depositInsuranceUsd.toLocaleString('es-EC')} por banco: es lo que cubre el seguro de depósitos COSEDE.`,
  })

  // ---------- 3) Mundo ----------
  const w = m.world
  const realUs = w.treasury1yPct - w.usInflationPct
  signals.push({
    id: 'fed',
    scope: 'mundo',
    tone: w.fedTrend === 'sube' ? 'atento' : 'bien',
    title:
      w.fedTrend === 'sube'
        ? `La Reserva Federal está subiendo tasas (${pct(w.fedRatePct)})`
        : w.fedTrend === 'baja'
          ? `La Reserva Federal está bajando tasas (${pct(w.fedRatePct)})`
          : `La Reserva Federal mantiene tasas (${pct(w.fedRatePct)})`,
    detail:
      w.fedTrend === 'sube'
        ? 'Como Ecuador usa dólares, esto se siente aquí: los créditos se encarecen y el ahorro a plazo paga mejor. La bolsa suele moverse más.'
        : 'Tasas a la baja abaratan los créditos y suelen bajar lo que pagan las pólizas nuevas: asegurar hoy un plazo largo puede convenir.',
  })
  signals.push({
    id: 'tesoro',
    scope: 'mundo',
    tone: realUs > 0 ? 'bien' : 'atento',
    title: `Bonos de EE.UU. a 1 año: ${pct(w.treasury1yPct)}`,
    detail: `Con inflación de EE.UU. en ${pct(w.usInflationPct)}, rinden ${realUs > 0 ? 'algo más' : 'menos'} que la inflación. Son de lo más seguro del mundo, pero se compran con un intermediario autorizado.`,
  })
  const drop = w.sp500FromHighPct
  signals.push({
    id: 'bolsa',
    scope: 'mundo',
    tone: drop <= -20 ? 'atento' : drop <= -10 ? 'atento' : 'bien',
    title:
      drop <= -20
        ? `La bolsa de EE.UU. cayó ${pct(Math.abs(drop))} desde su máximo`
        : drop <= -5
          ? `La bolsa de EE.UU. está ${pct(Math.abs(drop))} bajo su máximo`
          : 'La bolsa de EE.UU. está cerca de su máximo',
    detail: `${
      drop <= -20
        ? 'Las caídas grandes han sido buenos momentos para quien invierte a 5 años o más, pero pueden seguir cayendo.'
        : 'Nadie sabe si sube o baja mañana.'
    } Valuación: ${w.sp500ForwardPe.toFixed(1).replace('.', ',')} veces las ganancias esperadas${
      w.sp500ForwardPe > 20 ? ' (cara)' : w.sp500ForwardPe < 15 ? ' (barata)' : ' (normal)'
    }. Si inviertes en bolsa, hazlo de a poco cada mes y solo con dinero que no necesites en 5 años.`,
  })

  // ---------- Veredicto ----------
  const ideas: AgentResult['ideas'] = []
  let verdict: Verdict
  let headline: string
  let summary: string
  if (expensive.length > 0 || !fundOk || p.cuotas === 'peligro' || p.freeCents <= 0) {
    verdict = 'primero'
    headline = 'Todavía no: primero ordena tu base'
    const first =
      p.freeCents <= 0
        ? 'libera espacio en tu presupuesto'
        : expensive.length > 0
          ? `paga tu deuda con ${expensive[0].creditor}`
          : p.cuotas === 'peligro'
            ? 'baja tus cuotas diferidas'
            : 'completa tu fondo de emergencia'
    summary = `Lo que más rinde para ti ahora es ${first}. Cuando lo logres, te diré cómo empezar a invertir.`
    if (!fundOk && expensive.length === 0 && p.freeCents > 0) {
      ideas.push({ horizon: 'Tu fondo de emergencia', text: `Guárdalo en una cuenta de ahorro o póliza corta (30–60 días, cerca de ${pct(e.shortDepositPct)}): que rinda algo, pero que puedas sacarlo rápido.` })
    }
  } else if (stale) {
    verdict = 'espera'
    headline = 'Datos del mercado desactualizados'
    summary = 'Tu base está lista, pero los datos del mercado tienen más de 2 meses. Actualiza la app antes de decidir.'
  } else if (realLong <= 0 && realUs <= 0) {
    verdict = 'espera'
    headline = 'Puedes ahorrar, pero las opciones seguras no le ganan a la inflación'
    summary = 'Mantén tu dinero en plazos cortos mientras mejoran las tasas, y compara antes de comprometerte a largo plazo.'
  } else {
    verdict = 'invierte'
    headline = 'Sí, estás listo para empezar a invertir'
    summary = `Tu base está en orden y ${realLong > 0 ? `las pólizas a 1 año dan una ganancia real cercana al ${pct(realLong)}` : 'hay opciones que le ganan a la inflación'}. Empieza con lo seguro y ve de a poco.`
    ideas.push(
      { horizon: 'Lo necesitas en menos de 1 año', text: `Cuenta de ahorro o póliza corta (cerca de ${pct(e.shortDepositPct)}). Lo importante es poder sacarlo.` },
      { horizon: 'De 1 a 3 años', text: `Póliza a plazo fijo a 1 año (cerca de ${pct(e.longDepositPct)}). Reparte en bancos sólidos y no pases de $${e.depositInsuranceUsd.toLocaleString('es-EC')} por banco.` },
      {
        horizon: '5 años o más (aceptas que baje a veces)',
        text: 'Una parte en fondos que siguen a todo el mercado (índices globales), comprando un poco cada mes. Solo a través de casas de valores o plataformas autorizadas.',
      },
    )
  }
  const monthlyCents = verdict === 'primero' ? 0 : Math.max(0, Math.floor((p.freeCents * 0.5) / 500) * 500)

  return { verdict, headline, summary, signals, ideas, monthlyCents, stale }
}

/** Valor futuro de ahorrar `monthlyCents` cada mes por `years` años a `annualPct` (con lo inicial). */
export function futureValue(initialCents: number, monthlyCents: number, annualPct: number, years: number): { totalCents: number; contributedCents: number; gainCents: number } {
  const n = Math.max(0, Math.round(years * 12))
  const i = annualPct / 100 / 12
  const growth = Math.pow(1 + i, n)
  const total = i > 0 ? initialCents * growth + monthlyCents * ((growth - 1) / i) : initialCents + monthlyCents * n
  const contributed = initialCents + monthlyCents * n
  const totalCents = Math.round(total)
  return { totalCents, contributedCents: contributed, gainCents: totalCents - contributed }
}

/** Preguntas del detector de estafas: si alguna es "sí", no inviertas. */
export const SCAM_CHECKS = [
  'Te garantizan ganancias o dicen que “no hay riesgo”.',
  'Prometen más del 2 % al mes (más de 25 % al año).',
  'Ganas más si traes a otras personas.',
  'Te piden decidir rápido (“solo hoy”, “cupos limitados”).',
  'No está registrada en la Superintendencia de Bancos, de Compañías o de Economía Popular y Solidaria.',
  'Te piden pagar en criptomonedas, efectivo o a la cuenta de una persona.',
]
