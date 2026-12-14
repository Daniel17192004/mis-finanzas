import { formatMoney } from './money'

/** Límite de seguridad para las simulaciones: 100 años. */
export const MAX_MONTHS = 1200

export interface DebtInput {
  id: number | string
  creditor: string
  balanceCents: number
  minPaymentCents: number
  /** Tasa de interés anual en porcentaje, por ejemplo 16.5 para 16,5 %. */
  annualRatePct: number
}

/** Interés de un mes (tasa anual / 12), redondeado al centavo. */
export function monthlyInterestCents(balanceCents: number, annualRatePct: number): number {
  if (balanceCents <= 0 || annualRatePct <= 0) return 0
  return Math.round((balanceCents * annualRatePct) / 100 / 12)
}

export type NeverReason = 'no_payment' | 'payment_below_interest' | 'too_long'

export type PayoffResult =
  | { status: 'ok'; months: number; totalInterestCents: number; totalPaidCents: number }
  | { status: 'never'; reason: NeverReason; firstMonthInterestCents: number }

/**
 * Amortiza una deuda pagando una cuota fija cada mes.
 * Cada mes: se suma el interés al saldo y luego se descuenta el pago.
 */
export function amortize(balanceCents: number, annualRatePct: number, paymentCents: number): PayoffResult {
  if (balanceCents <= 0) return { status: 'ok', months: 0, totalInterestCents: 0, totalPaidCents: 0 }
  const firstMonthInterestCents = monthlyInterestCents(balanceCents, annualRatePct)
  if (paymentCents <= 0) return { status: 'never', reason: 'no_payment', firstMonthInterestCents }
  if (paymentCents <= firstMonthInterestCents) {
    return { status: 'never', reason: 'payment_below_interest', firstMonthInterestCents }
  }
  let balance = balanceCents
  let months = 0
  let totalInterestCents = 0
  let totalPaidCents = 0
  while (balance > 0) {
    if (months >= MAX_MONTHS) return { status: 'never', reason: 'too_long', firstMonthInterestCents }
    months++
    const interest = monthlyInterestCents(balance, annualRatePct)
    balance += interest
    totalInterestCents += interest
    const pay = Math.min(paymentCents, balance)
    balance -= pay
    totalPaidCents += pay
  }
  return { status: 'ok', months, totalInterestCents, totalPaidCents }
}

/** Explicación en español de por qué una deuda no se termina de pagar. */
export function neverReasonText(r: { reason: NeverReason; firstMonthInterestCents: number }): string {
  switch (r.reason) {
    case 'no_payment':
      return 'Sin cuota mensual esta deuda nunca se termina.'
    case 'payment_below_interest':
      return `La cuota no cubre ni el interés del mes (${formatMoney(r.firstMonthInterestCents)}). Con esta cuota la deuda nunca se termina.`
    case 'too_long':
      return 'Con esta cuota tardarías más de 100 años en pagarla.'
  }
}

export type Strategy = 'avalanche' | 'snowball'

export const STRATEGY_LABEL: Record<Strategy, string> = {
  avalanche: 'Avalancha',
  snowball: 'Bola de nieve',
}

/**
 * Orden de ataque.
 * - Avalancha: tasa más alta primero (empate: saldo más chico).
 * - Bola de nieve: saldo más chico primero (empate: tasa más alta).
 */
export function orderDebts<T extends DebtInput>(debts: T[], strategy: Strategy): T[] {
  const copy = debts.filter((d) => d.balanceCents > 0)
  copy.sort((a, b) => {
    if (strategy === 'avalanche') {
      return b.annualRatePct - a.annualRatePct || a.balanceCents - b.balanceCents || a.creditor.localeCompare(b.creditor)
    }
    return a.balanceCents - b.balanceCents || b.annualRatePct - a.annualRatePct || a.creditor.localeCompare(b.creditor)
  })
  return copy
}

export interface DebtPayoff {
  id: DebtInput['id']
  creditor: string
  /** Mes (1 = el próximo pago) en que se termina de pagar. */
  month: number
}

export interface PlanResult {
  feasible: boolean
  months: number
  totalInterestCents: number
  totalPaidCents: number
  monthlyBudgetCents: number
  payoffs: DebtPayoff[]
}

export interface StrategyResult extends PlanResult {
  strategy: Strategy
  order: DebtInput['id'][]
}

/**
 * Simula pagar todas las deudas con un presupuesto mensual fijo:
 * suma de las cuotas mínimas + el extra. Cada mes se pagan los mínimos
 * y todo lo que sobra (incluidas las cuotas de las deudas ya terminadas)
 * va a la deuda prioritaria según la estrategia.
 */
export function simulateStrategy(debts: DebtInput[], extraCents: number, strategy: Strategy): StrategyResult {
  const ordered = orderDebts(debts, strategy)
  const extra = Math.max(0, Math.round(extraCents))
  const monthlyBudgetCents = ordered.reduce((a, d) => a + Math.max(0, d.minPaymentCents), 0) + extra
  const balances = new Map<DebtInput['id'], number>(ordered.map((d) => [d.id, d.balanceCents]))
  const payoffs: DebtPayoff[] = []
  let months = 0
  let totalInterestCents = 0
  let totalPaidCents = 0
  const base = { strategy, order: ordered.map((d) => d.id), monthlyBudgetCents }

  if (ordered.length === 0) {
    return { ...base, feasible: true, months: 0, totalInterestCents: 0, totalPaidCents: 0, payoffs }
  }

  const open = () => ordered.filter((d) => (balances.get(d.id) ?? 0) > 0)

  while (open().length > 0) {
    if (months >= MAX_MONTHS) {
      return { ...base, feasible: false, months, totalInterestCents, totalPaidCents, payoffs }
    }
    months++
    const current = open()
    let monthInterest = 0
    for (const d of current) {
      const interest = monthlyInterestCents(balances.get(d.id)!, d.annualRatePct)
      balances.set(d.id, balances.get(d.id)! + interest)
      monthInterest += interest
    }
    totalInterestCents += monthInterest
    // Si todo el presupuesto no alcanza ni para el interés del primer mes, nunca se termina.
    if (months === 1 && monthlyBudgetCents <= monthInterest) {
      return { ...base, feasible: false, months: 0, totalInterestCents: 0, totalPaidCents: 0, payoffs }
    }
    let available = monthlyBudgetCents
    // 1) Cuotas mínimas
    for (const d of current) {
      const bal = balances.get(d.id)!
      const pay = Math.min(Math.max(0, d.minPaymentCents), bal, available)
      balances.set(d.id, bal - pay)
      available -= pay
      totalPaidCents += pay
    }
    // 2) Lo que sobra va a la deuda prioritaria (y si se termina, a la siguiente)
    for (const d of ordered) {
      if (available <= 0) break
      const bal = balances.get(d.id)!
      if (bal <= 0) continue
      const pay = Math.min(bal, available)
      balances.set(d.id, bal - pay)
      available -= pay
      totalPaidCents += pay
    }
    for (const d of current) {
      if (balances.get(d.id)! <= 0) payoffs.push({ id: d.id, creditor: d.creditor, month: months })
    }
  }
  return { ...base, feasible: true, months, totalInterestCents, totalPaidCents, payoffs }
}

/** Escenario base: pagar solo la cuota mínima de cada deuda, sin reinvertir nada. */
export function simulateMinimumOnly(debts: DebtInput[]): PlanResult {
  const active = debts.filter((d) => d.balanceCents > 0)
  const monthlyBudgetCents = active.reduce((a, d) => a + Math.max(0, d.minPaymentCents), 0)
  let feasible = true
  let months = 0
  let totalInterestCents = 0
  let totalPaidCents = 0
  const payoffs: DebtPayoff[] = []
  for (const d of active) {
    const r = amortize(d.balanceCents, d.annualRatePct, d.minPaymentCents)
    if (r.status === 'never') {
      feasible = false
      continue
    }
    months = Math.max(months, r.months)
    totalInterestCents += r.totalInterestCents
    totalPaidCents += r.totalPaidCents
    payoffs.push({ id: d.id, creditor: d.creditor, month: r.months })
  }
  payoffs.sort((a, b) => a.month - b.month)
  return { feasible, months, totalInterestCents, totalPaidCents, monthlyBudgetCents, payoffs }
}

export interface StrategyComparison {
  baseline: PlanResult
  avalanche: StrategyResult
  snowball: StrategyResult
  /** Interés ahorrado frente a pagar solo mínimos (null si con mínimos nunca terminas). */
  avalancheSavingsCents: number | null
  snowballSavingsCents: number | null
  recommended: Strategy
  reason: string
}

/** Diferencia de interés a partir de la cual conviene claramente la avalancha: $10. */
export const MEANINGFUL_DIFF_CENTS = 1000

export function compareStrategies(debts: DebtInput[], extraCents: number): StrategyComparison {
  const baseline = simulateMinimumOnly(debts)
  const avalanche = simulateStrategy(debts, extraCents, 'avalanche')
  const snowball = simulateStrategy(debts, extraCents, 'snowball')
  const savings = (r: PlanResult) =>
    baseline.feasible && r.feasible ? baseline.totalInterestCents - r.totalInterestCents : null

  let recommended: Strategy = 'avalanche'
  let reason: string
  const active = debts.filter((d) => d.balanceCents > 0)

  if (active.length === 0) {
    reason = 'No tienes deudas registradas. ¡Todo tu 10 % puede ir al ahorro!'
  } else if (!avalanche.feasible && !snowball.feasible) {
    reason =
      'Con este pago mensual no alcanzas a cubrir los intereses. Sube el pago extra o negocia con el acreedor de la tasa más alta.'
  } else if (active.length === 1) {
    reason = `Solo tienes una deuda: pon todo el extra en ${active[0].creditor}.`
  } else {
    const diff = snowball.totalInterestCents - avalanche.totalInterestCents
    const monthsDiff = snowball.months - avalanche.months
    if (!snowball.feasible || diff >= MEANINGFUL_DIFF_CENTS || monthsDiff > 0) {
      recommended = 'avalanche'
      const saved = `La avalancha te ahorra ${formatMoney(Math.max(0, diff))} en intereses frente a la bola de nieve`
      const sooner = monthsDiff > 0 ? ` y terminas ${monthsDiff} ${monthsDiff === 1 ? 'mes' : 'meses'} antes` : ''
      reason = `${saved}${sooner}. Es la opción más barata.`
    } else {
      recommended = 'snowball'
      reason =
        diff > 0
          ? `La diferencia de interés es pequeña (${formatMoney(diff)}), así que te conviene la bola de nieve: terminas una deuda antes y eso te motiva a seguir.`
          : 'Las dos estrategias cuestan lo mismo, así que te conviene la bola de nieve: terminas una deuda antes y eso te motiva a seguir.'
    }
  }

  return {
    baseline,
    avalanche,
    snowball,
    avalancheSavingsCents: savings(avalanche),
    snowballSavingsCents: savings(snowball),
    recommended,
    reason,
  }
}

/** Qué deuda atacar primero y por qué, según la estrategia elegida. */
export function recommendTarget<T extends DebtInput>(debts: T[], strategy: Strategy): { debt: T; reason: string } | null {
  const [first] = orderDebts(debts, strategy)
  if (!first) return null
  const rate = `${String(first.annualRatePct).replace('.', ',')} %`
  if (strategy === 'avalanche') {
    return {
      debt: first,
      reason: `Ataca primero ${first.creditor}: tiene la tasa más alta (${rate} anual). Cada dólar extra que pongas ahí te ahorra más interés que en cualquier otra deuda.`,
    }
  }
  return {
    debt: first,
    reason: `Ataca primero ${first.creditor}: es la deuda más pequeña (${formatMoney(first.balanceCents)}). La terminas pronto y su cuota queda libre para la siguiente.`,
  }
}

/** Deudas cuya cuota mínima no cubre el interés mensual (crecen solas). */
export function debtsWithProblems<T extends DebtInput>(debts: T[]): T[] {
  return debts.filter(
    (d) => d.balanceCents > 0 && d.minPaymentCents <= monthlyInterestCents(d.balanceCents, d.annualRatePct),
  )
}

/** Aplica un pago al saldo. Nunca deja el saldo negativo. */
export function applyPayment(balanceCents: number, paymentCents: number): { newBalanceCents: number; overpaidCents: number } {
  const newBalanceCents = Math.max(0, balanceCents - paymentCents)
  return { newBalanceCents, overpaidCents: Math.max(0, paymentCents - balanceCents) }
}
