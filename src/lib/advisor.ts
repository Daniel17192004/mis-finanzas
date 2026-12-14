import { compareStrategies, debtsWithProblems, type DebtInput } from './debts'
import { formatMoney, formatPercent } from './money'

/** Aporte personal general al IESS (afiliado en relación de dependencia). */
export const IESS_PERSONAL_RATE = 9.45

export function iessContributionCents(grossCents: number, ratePct = IESS_PERSONAL_RATE): number {
  return Math.round((grossCents * ratePct) / 100)
}

export type IncomeType = 'fijo' | 'variable'
export type MainGoal = 'deudas' | 'ahorro' | 'meta' | 'orden'

export const GOAL_LABEL: Record<MainGoal, string> = {
  deudas: 'Salir de deudas',
  ahorro: 'Empezar a ahorrar',
  meta: 'Juntar para algo (viaje, carro, estudios…)',
  orden: 'Ordenar mis gastos',
}

export interface AdvisorInput {
  netCents: number
  fixedNeedsCents: number
  fixedWantsCents: number
  debts: DebtInput[]
  emergencySavedCents: number
  dependents: number
  incomeType: IncomeType
  goal: MainGoal
}

export type HealthLevel = 'solida' | 'estable' | 'riesgo' | 'critica'

export const HEALTH_LABEL: Record<HealthLevel, string> = {
  solida: 'Sólida',
  estable: 'Estable',
  riesgo: 'En riesgo',
  critica: 'Crítica',
}

export interface AdvisorStep {
  id: string
  priority: 'urgente' | 'importante' | 'siguiente'
  title: string
  detail: string
}

export interface Diagnosis {
  /** Lo que queda cada mes después de gastos fijos y cuotas mínimas. */
  freeCents: number
  minPaymentsCents: number
  totalDebtCents: number
  /** Cuotas mínimas / neto. */
  debtRatio: number
  /** Gastos fijos (necesidades + gustos) / neto. */
  fixedRatio: number
  /** Meses de gastos esenciales que cubre lo ahorrado. */
  emergencyCoverageMonths: number
  /** Meses recomendados para el fondo de emergencia según tu situación. */
  recommendedEmergencyMonths: number
  emergencyTargetCents: number
  /** Cuánto conviene poner extra a deudas y a ahorro cada mes. */
  suggestedDebtExtraCents: number
  suggestedSavingCents: number
  score: number
  level: HealthLevel
  steps: AdvisorStep[]
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Redondea hacia abajo a múltiplos de $5 para dar cifras fáciles de cumplir. */
function friendly(cents: number): number {
  if (cents <= 0) return 0
  const step = 500
  return Math.max(step, Math.floor(cents / step) * step)
}

/** Meses de fondo recomendados: 3 base; 6 si el ingreso es variable o hay personas que dependen de ti. */
export function recommendedEmergencyMonths(incomeType: IncomeType, dependents: number): number {
  return incomeType === 'variable' || dependents > 0 ? 6 : 3
}

export function diagnose(input: AdvisorInput): Diagnosis {
  const net = Math.max(0, input.netCents)
  const activeDebts = input.debts.filter((d) => d.balanceCents > 0)
  const minPaymentsCents = activeDebts.reduce((a, d) => a + d.minPaymentCents, 0)
  const totalDebtCents = activeDebts.reduce((a, d) => a + d.balanceCents, 0)
  const fixedTotal = input.fixedNeedsCents + input.fixedWantsCents
  const freeCents = net - fixedTotal - minPaymentsCents
  const debtRatio = net > 0 ? minPaymentsCents / net : minPaymentsCents > 0 ? 1 : 0
  const fixedRatio = net > 0 ? fixedTotal / net : fixedTotal > 0 ? 1 : 0
  const essential = Math.max(1, input.fixedNeedsCents + minPaymentsCents)
  const emergencyCoverageMonths = input.emergencySavedCents / essential
  const recMonths = recommendedEmergencyMonths(input.incomeType, input.dependents)
  const emergencyTargetCents = input.fixedNeedsCents * recMonths
  const problems = debtsWithProblems(activeDebts)
  const expensiveDebts = activeDebts.filter((d) => d.annualRatePct >= 15)

  // Reparto sugerido de lo que queda libre (dejando un margen para gastos variables del mes).
  const usable = Math.max(0, freeCents)
  const forVariable = Math.round(usable * 0.5)
  const toDistribute = usable - forVariable
  const miniFundMissing = emergencyCoverageMonths < 1
  let debtShare = 0
  if (activeDebts.length > 0) debtShare = miniFundMissing ? 0.4 : expensiveDebts.length > 0 ? 0.8 : 0.6
  const suggestedDebtExtraCents = friendly(Math.round(toDistribute * debtShare))
  const suggestedSavingCents = friendly(toDistribute - suggestedDebtExtraCents)

  // Puntaje de salud financiera (0-100)
  let score = 100
  if (freeCents < 0) score -= 40
  else if (net > 0 && freeCents / net < 0.1) score -= 15
  score -= clamp(Math.round((debtRatio - 0.15) * 100), 0, 30)
  if (problems.length > 0) score -= 15
  if (emergencyCoverageMonths < 1) score -= 15
  else if (emergencyCoverageMonths < recMonths) score -= 7
  if (fixedRatio > 0.8) score -= 10
  score = clamp(score, 0, 100)
  const level: HealthLevel = score >= 80 ? 'solida' : score >= 60 ? 'estable' : score >= 40 ? 'riesgo' : 'critica'

  const steps: AdvisorStep[] = []

  if (net === 0) {
    steps.push({
      id: 'ingreso',
      priority: 'urgente',
      title: 'Registra tu ingreso',
      detail: 'Sin tu ingreso no puedo calcular tu presupuesto. Agrégalo en Plan → Ingresos.',
    })
  }

  if (freeCents < 0) {
    steps.push({
      id: 'deficit',
      priority: 'urgente',
      title: `Te faltan ${formatMoney(-freeCents)} cada mes`,
      detail:
        'Tus gastos fijos y cuotas superan tu ingreso. Primero recorta gustos fijos (suscripciones, salidas), luego busca un ingreso extra o negocia plazos más largos en tus deudas para bajar las cuotas.',
    })
  }

  for (const d of problems) {
    steps.push({
      id: `interes-${d.id}`,
      priority: 'urgente',
      title: `${d.creditor} crece sola`,
      detail: `Su cuota no cubre ni el interés del mes. Llama al acreedor para refinanciar o paga más de ${formatMoney(Math.round((d.balanceCents * d.annualRatePct) / 1200) + 100)} al mes.`,
    })
  }

  if (net > 0 && debtRatio > 0.36) {
    steps.push({
      id: 'ratio',
      priority: 'urgente',
      title: `Tus cuotas se llevan el ${formatPercent(debtRatio)} de tu ingreso`,
      detail: 'Lo sano es menos del 36 %. No tomes deudas nuevas y evita usar la tarjeta de crédito hasta bajar de ese nivel.',
    })
  }

  if (miniFundMissing && freeCents > 0) {
    const mini = Math.max(input.fixedNeedsCents, 10000)
    steps.push({
      id: 'mini-fondo',
      priority: 'importante',
      title: `Junta un colchón de ${formatMoney(mini)}`,
      detail: `Un mes de gastos esenciales te evita endeudarte ante cualquier imprevisto. Aparta ${formatMoney(Math.max(suggestedSavingCents, 500))} al mes en una cuenta separada.`,
    })
  }

  if (activeDebts.length > 0 && freeCents > 0) {
    const c = compareStrategies(activeDebts, suggestedDebtExtraCents)
    const plan = c[c.recommended]
    const first = plan.order.length ? activeDebts.find((d) => d.id === plan.order[0]) : undefined
    steps.push({
      id: 'deudas',
      priority: input.goal === 'deudas' || expensiveDebts.length > 0 ? 'importante' : 'siguiente',
      title: first ? `Ataca primero ${first.creditor}` : 'Ataca tus deudas',
      detail: plan.feasible
        ? `Paga el mínimo en todas y pon ${formatMoney(suggestedDebtExtraCents)} extra en ${first?.creditor ?? 'la primera'}. Así quedas libre en ${plan.months} ${plan.months === 1 ? 'mes' : 'meses'}${
            c.baseline.feasible && c.baseline.totalInterestCents > plan.totalInterestCents
              ? ` y te ahorras ${formatMoney(c.baseline.totalInterestCents - plan.totalInterestCents)} en intereses`
              : ''
          }.`
        : 'Con lo que te queda libre todavía no alcanzas a cubrir los intereses. Recorta gastos o refinancia antes de seguir.',
    })
  }

  if (!miniFundMissing && emergencyCoverageMonths < recMonths && freeCents > 0) {
    steps.push({
      id: 'fondo',
      priority: activeDebts.length > 0 ? 'siguiente' : 'importante',
      title: `Completa tu fondo de emergencia: ${formatMoney(emergencyTargetCents)}`,
      detail: `Te recomiendo ${recMonths} meses de gastos esenciales${
        recMonths === 6 ? ' porque tu ingreso es variable o hay personas que dependen de ti' : ''
      }. Llevas ${emergencyCoverageMonths.toFixed(1).replace('.', ',')} meses cubiertos.`,
    })
  }

  if (net > 0 && input.fixedWantsCents / net > 0.2) {
    steps.push({
      id: 'gustos',
      priority: 'importante',
      title: 'Tus gustos fijos pasan del 20 %',
      detail: `Pagas ${formatMoney(input.fixedWantsCents)} al mes en gustos fijos. Revisa suscripciones que no uses: cada dólar que liberes acelera tu plan.`,
    })
  }

  if (activeDebts.length === 0 && emergencyCoverageMonths >= recMonths && freeCents > 0) {
    steps.push({
      id: 'invertir',
      priority: 'siguiente',
      title: 'Haz crecer tu dinero',
      detail: `Ya tienes tu fondo completo y sin deudas. Pon ${formatMoney(suggestedSavingCents)} al mes en una póliza de acumulación o inversión de bajo riesgo, y define una meta con fecha.`,
    })
  }

  if (input.goal === 'meta' && freeCents > 0) {
    steps.push({
      id: 'meta',
      priority: 'siguiente',
      title: 'Ponle fecha a tu meta',
      detail: `Si apartas ${formatMoney(suggestedSavingCents)} al mes, en un año tendrás ${formatMoney(suggestedSavingCents * 12)}. Hazlo después de tener tu colchón de emergencia.`,
    })
  }

  steps.push({
    id: 'registro',
    priority: 'siguiente',
    title: 'Registra cada gasto apenas lo hagas',
    detail: 'Con tus gastos reales te aviso a tiempo cuando te acerques al límite de cada categoría.',
  })

  return {
    freeCents,
    minPaymentsCents,
    totalDebtCents,
    debtRatio,
    fixedRatio,
    emergencyCoverageMonths,
    recommendedEmergencyMonths: recMonths,
    emergencyTargetCents,
    suggestedDebtExtraCents: activeDebts.length > 0 ? suggestedDebtExtraCents : 0,
    suggestedSavingCents,
    score,
    level,
    steps,
  }
}
