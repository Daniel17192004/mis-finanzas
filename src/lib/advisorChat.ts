import type { Diagnosis } from './advisor'
import type { MonthSummary } from './summary'
import { CATEGORY_LABEL, CATEGORIES } from './types'
import { formatMoney, formatPercent } from './money'

export type Verdict = 'si' | 'cuidado' | 'no'

export interface ChatContext {
  summary: MonthSummary
  diagnosis: Diagnosis
  /** Libre de deudas: mes en texto (ej. "marzo de 2027") o null si no hay deudas / no se termina. */
  freedomText: string | null
  debtCount: number
}

export interface Answer {
  verdict?: Verdict
  text: string
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** ¿Me alcanza para comprar algo de este valor? */
export function canAfford(amountCents: number, ctx: ChatContext): Answer {
  const { summary: s, diagnosis: d } = ctx
  const want = s.budgets.find((b) => b.category === 'gusto')
  const wantLeft = Math.max(0, want?.diffCents ?? 0)
  const saving = d.suggestedSavingCents
  const monthsToSave = saving > 0 ? Math.ceil(amountCents / saving) : null
  const saveTip = monthsToSave
    ? ` Si apartas ${formatMoney(saving)} al mes, lo juntas en ${plural(monthsToSave, 'mes', 'meses')}.`
    : ''

  if (amountCents <= 0) return { text: 'Escribe cuánto cuesta lo que quieres comprar.' }
  if (amountCents > s.availableCents) {
    const left = Math.max(0, s.availableCents)
    return {
      verdict: 'no',
      text: `No te alcanza este mes: te quedan ${formatMoney(left)} y te faltarían ${formatMoney(amountCents - left)}. No lo pongas en tarjeta de crédito.${saveTip}`,
    }
  }
  if (d.freeCents < 0) {
    return { verdict: 'no', text: `Mejor no: tus gastos fijos y cuotas ya superan tu ingreso por ${formatMoney(-d.freeCents)} al mes. Primero hay que equilibrar eso.` }
  }
  const urgent = d.steps.find((st) => st.priority === 'urgente')
  if (urgent) {
    return { verdict: 'no', text: `Por ahora no. Tienes algo urgente por resolver: ${urgent.title.toLowerCase()}. Ese dinero rinde más ahí.` }
  }
  if (amountCents <= wantLeft && d.emergencyCoverageMonths >= 1) {
    return {
      verdict: 'si',
      text: `Sí, puedes. Está dentro de tu presupuesto de gustos: te quedan ${formatMoney(wantLeft)} y después te quedarían ${formatMoney(wantLeft - amountCents)} para el resto del mes.`,
    }
  }
  if (amountCents <= wantLeft) {
    return {
      verdict: 'cuidado',
      text: `Te alcanza dentro de tus gustos, pero todavía no tienes un colchón de emergencia de un mes. Si no es urgente, primero junta ese colchón.${saveTip}`,
    }
  }
  return {
    verdict: 'cuidado',
    text: `Te alcanza, pero te sales de tu presupuesto de gustos por ${formatMoney(amountCents - wantLeft)}${
      ctx.debtCount > 0 ? ' y ese dinero podría ir a tus deudas' : ''
    }. Mejor planéalo.${saveTip}`,
  }
}

export type Topic = 'como_voy' | 'deuda_o_ahorro' | 'cuanto_ahorrar' | 'cuando_libre' | 'donde_gasto' | 'recortar'

export const TOPIC_QUESTION: Record<Topic, string> = {
  como_voy: '¿Cómo voy este mes?',
  deuda_o_ahorro: '¿Pago deudas o ahorro?',
  cuanto_ahorrar: '¿Cuánto debo ahorrar al mes?',
  cuando_libre: '¿Cuándo salgo de deudas?',
  donde_gasto: '¿En qué gasto más?',
  recortar: '¿Qué puedo recortar?',
}

export function answer(topic: Topic, ctx: ChatContext): Answer {
  const { summary: s, diagnosis: d } = ctx
  switch (topic) {
    case 'como_voy': {
      if (s.netCents <= 0) return { text: 'Todavía no tengo tu ingreso de este mes. Agrégalo en Plan → Ingresos.' }
      const over = s.budgets.filter((b) => b.over)
      if (s.availableCents < 0) return { verdict: 'no', text: `Vas en rojo: gastaste ${formatMoney(-s.availableCents)} más de lo que ganaste. Frena los gastos que no sean necesarios hasta fin de mes.` }
      if (over.length > 0) {
        return {
          verdict: 'cuidado',
          text: `Llevas ${formatPercent(s.spentRatio)} de tu ingreso gastado y te pasaste en ${over.map((b) => CATEGORY_LABEL[b.category].toLowerCase()).join(' y ')}. Te quedan ${formatMoney(s.availableCents)}.`,
        }
      }
      return { verdict: 'si', text: `Vas bien: llevas ${formatPercent(s.spentRatio)} gastado y te quedan ${formatMoney(s.availableCents)}. Ninguna categoría se pasó del presupuesto.` }
    }
    case 'deuda_o_ahorro': {
      if (ctx.debtCount === 0) return { text: `No tienes deudas, así que todo a ahorro: primero tu fondo de emergencia de ${formatMoney(d.emergencyTargetCents)} y luego tus metas.` }
      if (d.emergencyCoverageMonths < 1) {
        return { text: `Las dos cosas, en este orden: primero un colchón pequeño (un mes de gastos esenciales) para no endeudarte más ante un imprevisto, y luego todo lo extra a las deudas. Te sugiero ${formatMoney(d.suggestedSavingCents)} a ahorro y ${formatMoney(d.suggestedDebtExtraCents)} extra a deudas.` }
      }
      return { text: `Deudas. Ya tienes un colchón básico, y casi ninguna inversión segura rinde más de lo que te cobran de interés. Pon ${formatMoney(d.suggestedDebtExtraCents)} extra al mes en deudas y sigue apartando ${formatMoney(d.suggestedSavingCents)} para completar tu fondo.` }
    }
    case 'cuanto_ahorrar': {
      if (d.freeCents <= 0) return { verdict: 'no', text: 'Ahora mismo no te sobra dinero para ahorrar. Primero hay que bajar gastos fijos o cuotas.' }
      const pct = s.netCents > 0 ? d.suggestedSavingCents / s.netCents : 0
      return {
        text: `Te recomiendo ${formatMoney(d.suggestedSavingCents)} al mes (${formatPercent(pct)} de tu ingreso). Apártalo apenas cobres, en una cuenta separada, no al final del mes. Tu meta de fondo de emergencia es ${formatMoney(d.emergencyTargetCents)} (${d.recommendedEmergencyMonths} meses de gastos esenciales).`,
      }
    }
    case 'cuando_libre': {
      if (ctx.debtCount === 0) return { verdict: 'si', text: 'No tienes deudas registradas. ¡Sigue así!' }
      if (!ctx.freedomText) return { verdict: 'no', text: 'Con los pagos actuales no terminas de pagar. Revisa tus cuotas en la pestaña Deudas: alguna no cubre el interés.' }
      return { text: `Si pagas las cuotas más el extra que tienes planeado, quedas libre de deudas en ${ctx.freedomText}. Cada dólar extra que pongas adelanta esa fecha.` }
    }
    case 'donde_gasto': {
      if (s.spentCents === 0) return { text: 'Este mes todavía no registras gastos. Toca “Agregar gasto” en Inicio cada vez que gastes.' }
      const top = [...CATEGORIES].sort((a, b) => s.byCategory[b] - s.byCategory[a])[0]
      const parts = CATEGORIES.filter((c) => s.byCategory[c] > 0).map((c) => `${CATEGORY_LABEL[c].toLowerCase()} ${formatMoney(s.byCategory[c])} (${formatPercent(s.byCategory[c] / s.spentCents)})`)
      return { text: `Donde más gastas es en ${CATEGORY_LABEL[top].toLowerCase()}. Este mes: ${parts.join(', ')}.` }
    }
    case 'recortar': {
      const want = s.budgets.find((b) => b.category === 'gusto')
      const tips: string[] = []
      if (want && want.over) tips.push(`te pasaste ${formatMoney(-want.diffCents)} en gustos este mes`)
      if (d.fixedRatio > 0.6) tips.push(`tus gastos fijos se llevan el ${formatPercent(d.fixedRatio)} de tu ingreso: revisa planes de celular, internet y suscripciones`)
      if (d.debtRatio > 0.2) tips.push(`tus cuotas son el ${formatPercent(d.debtRatio)} del ingreso: no tomes deudas nuevas`)
      if (tips.length === 0) return { verdict: 'si', text: 'Tus gastos están en orden. Revisa una vez al mes tus suscripciones y cancela las que no uses.' }
      return { verdict: 'cuidado', text: `Fíjate en esto: ${tips.join('; ')}.` }
    }
  }
}
