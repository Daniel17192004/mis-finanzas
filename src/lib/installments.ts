import { addMonths, compareMonths, parseMonthKey, type MonthKey } from './months'

/**
 * Compras diferidas (en cuotas) con tarjeta o crédito directo.
 * Sin intereses: el total se reparte en cuotas iguales (los centavos que sobran van en las primeras).
 * Con intereses: cuota fija (método francés, el que usan los bancos); la última se ajusta para cerrar en $0.
 */
export function installmentSchedule(totalCents: number, months: number, annualRatePct: number): number[] {
  const n = Math.max(1, Math.trunc(months))
  if (totalCents <= 0) return Array.from({ length: n }, () => 0)
  const r = annualRatePct / 100 / 12
  if (r <= 0) {
    const base = Math.floor(totalCents / n)
    const extra = totalCents - base * n
    return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0))
  }
  const payment = Math.round((totalCents * r) / (1 - Math.pow(1 + r, -n)))
  const out: number[] = []
  let balance = totalCents
  for (let i = 0; i < n; i++) {
    const interest = Math.round(balance * r)
    if (i === n - 1) {
      out.push(balance + interest)
      balance = 0
    } else {
      out.push(payment)
      balance = Math.max(0, balance - (payment - interest))
    }
  }
  return out
}

export interface InstallmentCost {
  monthlyCents: number
  totalPaidCents: number
  interestCents: number
}

export function installmentCost(totalCents: number, months: number, annualRatePct: number): InstallmentCost {
  const s = installmentSchedule(totalCents, months, annualRatePct)
  const totalPaidCents = s.reduce((a, c) => a + c, 0)
  return { monthlyCents: s[0] ?? 0, totalPaidCents, interestCents: totalPaidCents - totalCents }
}

/** Meses entre dos claves "AAAA-MM" (b − a). */
export function monthsBetween(a: MonthKey, b: MonthKey): number {
  const x = parseMonthKey(a)
  const y = parseMonthKey(b)
  return (y.year - x.year) * 12 + (y.month - x.month)
}

export interface InstallmentLike {
  totalCents: number
  months: number
  ratePct: number
  /** Mes de la primera cuota. */
  firstMonth: MonthKey
}

/** Cuota que toca en un mes: número (1..n) y monto, o null si ese mes no hay cuota. */
export function cuotaForMonth(p: InstallmentLike, month: MonthKey): { index: number; cents: number } | null {
  const k = monthsBetween(p.firstMonth, month)
  if (k < 0 || k >= p.months) return null
  return { index: k + 1, cents: installmentSchedule(p.totalCents, p.months, p.ratePct)[k] }
}

/** Último mes con cuota. */
export function lastCuotaMonth(p: InstallmentLike): MonthKey {
  return addMonths(p.firstMonth, p.months - 1)
}

export interface InstallmentStatus {
  /** Cuotas que faltan, contando la de este mes. */
  remainingCount: number
  /** Lo que falta pagar, contando la cuota de este mes. */
  remainingCents: number
  /** Cuota de este mes (0 si no hay). */
  thisMonthCents: number
  done: boolean
}

export function installmentStatus(p: InstallmentLike, currentMonth: MonthKey): InstallmentStatus {
  const s = installmentSchedule(p.totalCents, p.months, p.ratePct)
  const from = Math.max(0, monthsBetween(p.firstMonth, currentMonth))
  const rest = s.slice(from)
  const now = cuotaForMonth(p, currentMonth)
  return {
    remainingCount: rest.length,
    remainingCents: rest.reduce((a, c) => a + c, 0),
    thisMonthCents: now?.cents ?? 0,
    done: rest.length === 0,
  }
}

/** Total de cuotas comprometidas en cada uno de los próximos `n` meses (desde `from`, incluido). */
export function committedByMonth(list: InstallmentLike[], from: MonthKey, n = 12): { month: MonthKey; cents: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const month = addMonths(from, i)
    const cents = list.reduce((a, p) => a + (cuotaForMonth(p, month)?.cents ?? 0), 0)
    return { month, cents }
  })
}

/** Mes en que terminas de pagar todos los diferidos (null si no hay ninguno pendiente). */
export function freeOfInstallmentsMonth(list: InstallmentLike[], currentMonth: MonthKey): MonthKey | null {
  let last: MonthKey | null = null
  for (const p of list) {
    const end = lastCuotaMonth(p)
    if (compareMonths(end, currentMonth) < 0) continue
    if (!last || compareMonths(end, last) > 0) last = end
  }
  return last
}

export type CuotaLevel = 'ok' | 'cuidado' | 'peligro'

/** Qué tan pesadas son las cuotas frente al ingreso neto: hasta 10 % bien, hasta 20 % cuidado, más es peligro. */
export function cuotaLevel(cuotasCents: number, netCents: number): CuotaLevel {
  if (cuotasCents <= 0) return 'ok'
  if (netCents <= 0) return 'peligro'
  const ratio = cuotasCents / netCents
  return ratio <= 0.1 ? 'ok' : ratio <= 0.2 ? 'cuidado' : 'peligro'
}

/**
 * Busca una compra diferida ya registrada que corresponda a una compra con tarjeta
 * (para no contarla dos veces si llega por Gmail). Coincide si el valor es casi igual
 * (hasta $1 o 1 % de diferencia) y la primera cuota cae entre el mes de la compra y 2 meses después.
 */
export function matchInstallment<T extends { totalCents: number; firstMonth: MonthKey }>(purchase: { amountCents: number; date: string }, list: T[]): T | undefined {
  const month = purchase.date.slice(0, 7)
  const tolerance = Math.max(100, Math.round(purchase.amountCents * 0.01))
  return list.find((i) => {
    if (Math.abs(i.totalCents - purchase.amountCents) > tolerance) return false
    const gap = monthsBetween(month, i.firstMonth)
    return gap >= 0 && gap <= 2
  })
}

/** Primera cuota y día de cobro sugeridos para diferir una compra: el mes siguiente, el mismo día (máx. 28). */
export function deferDefaults(purchaseDate: string): { firstMonth: MonthKey; day: number } {
  return { firstMonth: addMonths(purchaseDate.slice(0, 7), 1), day: Math.min(28, Number(purchaseDate.slice(8, 10)) || 1) }
}
