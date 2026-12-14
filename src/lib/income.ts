export interface AmountItem {
  amountCents: number
}

export interface NetIncome {
  grossCents: number
  deductionsCents: number
  extrasCents: number
  netCents: number
}

/** Neto = sueldo bruto − descuentos (IESS, etc.) + ingresos extra. */
export function computeNetIncome(
  grossCents: number,
  deductions: AmountItem[],
  extras: AmountItem[] = [],
): NetIncome {
  const deductionsCents = deductions.reduce((a, d) => a + d.amountCents, 0)
  const extrasCents = extras.reduce((a, e) => a + e.amountCents, 0)
  return {
    grossCents,
    deductionsCents,
    extrasCents,
    netCents: grossCents - deductionsCents + extrasCents,
  }
}
