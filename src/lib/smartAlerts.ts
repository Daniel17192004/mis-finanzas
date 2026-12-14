import type { AgentResult } from './investAgent'
import type { CuotaLevel } from './installments'
import type { MarketSnapshot } from './market'
import { daysBetween } from './market'

/**
 * Avisos y recomendaciones para la pantalla de Inicio: junta tu situación (pagos que vienen,
 * cuotas, metas, deudas) con el agente de inversión y el mercado. Ordenados de más a menos urgente.
 */
export type AlertTone = 'urgente' | 'atento' | 'idea' | 'bien'

export interface SmartAlert {
  id: string
  tone: AlertTone
  title: string
  detail: string
  /** Pestaña donde se resuelve. */
  tab: 'inicio' | 'gastos' | 'deudas' | 'plan' | 'ajustes'
  /** Pantalla dentro de la pestaña (por ejemplo "metas" en Plan). */
  sub?: string
}

/** Pantalla exacta que abre cada aviso. */
const SUB: Record<string, { tab: SmartAlert['tab']; sub?: string }> = {
  'cuotas-bajan': { tab: 'plan', sub: 'fondo' },
  'meta-atrasada': { tab: 'plan', sub: 'metas' },
  meta: { tab: 'plan', sub: 'metas' },
  invertir: { tab: 'plan', sub: 'invertir' },
  'riesgo-pais': { tab: 'plan', sub: 'invertir' },
  bolsa: { tab: 'plan', sub: 'invertir' },
  fed: { tab: 'plan', sub: 'invertir' },
  datos: { tab: 'ajustes' },
}

export interface AlertInput {
  today: string
  /** Pagos fijos (incluye cuotas) con fecha de hoy en adelante, de este mes. */
  upcoming: { concept: string; date: string; amountCents: number }[]
  availableCents: number
  cuotasLevel: CuotaLevel
  /** Cuotas del próximo mes frente a este. */
  cuotasNextCents: number
  cuotasThisCents: number
  goals: { name: string; late: boolean; monthlyNeededCents: number | null; done: boolean }[]
  agent: AgentResult
  market: MarketSnapshot
}

const ORDER: Record<AlertTone, number> = { urgente: 0, atento: 1, idea: 2, bien: 3 }

export function buildSmartAlerts(a: AlertInput, fmt: (cents: number) => string): SmartAlert[] {
  const out: SmartAlert[] = []

  // Pagos de los próximos 3 días.
  const soon = a.upcoming.filter((u) => {
    const d = daysBetween(a.today, u.date)
    return d >= 0 && d <= 3
  })
  if (soon.length > 0) {
    const total = soon.reduce((s, u) => s + u.amountCents, 0)
    const first = soon[0]
    const d = daysBetween(a.today, first.date)
    out.push({
      id: 'pagos',
      tone: a.availableCents < 0 ? 'urgente' : 'atento',
      title:
        soon.length === 1
          ? `${first.concept}: ${d === 0 ? 'se paga hoy' : d === 1 ? 'se paga mañana' : `se paga en ${d} días`}`
          : `${soon.length} pagos en los próximos 3 días`,
      detail: `Ten listos ${fmt(total)}${a.availableCents < 0 ? '. Ojo: este mes ya gastaste más de lo que ganas.' : '.'}`,
      tab: 'gastos',
    })
  }

  // Cuotas diferidas.
  if (a.cuotasLevel === 'peligro') {
    out.push({ id: 'cuotas', tone: 'urgente', title: 'Tus cuotas pasan del 20 % de tu sueldo', detail: 'No difieras nada más hasta terminar alguna compra.', tab: 'deudas' })
  } else if (a.cuotasLevel === 'cuidado') {
    out.push({
      id: 'cuotas',
      tone: 'atento',
      title: 'Tus cuotas ya pesan entre el 10 % y el 20 % de tu sueldo',
      detail: 'Piensa dos veces antes de diferir otra compra.',
      tab: 'deudas',
    })
  }
  if (a.cuotasThisCents > 0 && a.cuotasNextCents < a.cuotasThisCents) {
    out.push({
      id: 'cuotas-bajan',
      tone: 'bien',
      title: `El próximo mes pagas ${fmt(a.cuotasThisCents - a.cuotasNextCents)} menos en cuotas`,
      detail: 'Aprovecha ese dinero para tu fondo de emergencia o una meta, en vez de diferir algo nuevo.',
      tab: 'plan',
    })
  }

  // Metas.
  const late = a.goals.find((g) => g.late && !g.done)
  if (late) {
    out.push({
      id: 'meta-atrasada',
      tone: 'atento',
      title: `Tu meta "${late.name}" se pasó de fecha`,
      detail: 'Cámbiale la fecha o el monto para que vuelva a ser alcanzable.',
      tab: 'plan',
    })
  }
  const next = a.goals.find((g) => !g.done && !g.late && g.monthlyNeededCents)
  if (next && next.monthlyNeededCents) {
    out.push({ id: 'meta', tone: 'idea', title: `Para "${next.name}" aparta ${fmt(next.monthlyNeededCents)} este mes`, detail: 'Así llegas a tiempo a tu meta.', tab: 'plan' })
  }

  // Agente de inversión.
  const ag = a.agent
  if (ag.verdict === 'invierte') {
    out.push({
      id: 'invertir',
      tone: 'idea',
      title: 'Tu agente dice: estás listo para invertir',
      detail: ag.monthlyCents > 0 ? `Podrías empezar con hasta ${fmt(ag.monthlyCents)} al mes. Mira cómo en Plan.` : 'Mira las opciones en Plan.',
      tab: 'plan',
    })
  } else if (ag.verdict === 'primero') {
    out.push({ id: 'invertir', tone: 'idea', title: ag.headline, detail: ag.summary, tab: 'plan' })
  }

  // Mercado.
  const m = a.market
  if (m.ecuador.countryRisk > 1000 && m.ecuador.countryRisk > m.ecuador.countryRiskPrev) {
    out.push({
      id: 'riesgo-pais',
      tone: 'atento',
      title: `Riesgo país alto y subiendo (${m.ecuador.countryRisk} puntos)`,
      detail: `No tengas más de $${m.ecuador.depositInsuranceUsd.toLocaleString('es-EC')} en un mismo banco: es lo que cubre el seguro COSEDE.`,
      tab: 'plan',
    })
  }
  if (m.world.sp500FromHighPct <= -20) {
    out.push({
      id: 'bolsa',
      tone: 'idea',
      title: 'La bolsa de EE.UU. cayó más de 20 %',
      detail: 'Si ya inviertes a largo plazo, no vendas por miedo. Si vas a empezar, hazlo de a poco cada mes.',
      tab: 'plan',
    })
  }
  if (m.world.fedTrend === 'sube') {
    out.push({
      id: 'fed',
      tone: 'idea',
      title: 'Las tasas en dólares están subiendo',
      detail: 'Los créditos y diferidos con intereses salen más caros; las pólizas nuevas pagan un poco mejor.',
      tab: 'plan',
    })
  }
  if (ag.stale) out.push({ id: 'datos', tone: 'atento', title: 'Los datos del mercado están viejos', detail: 'Actualiza la app en Ajustes → Actualizar ahora.', tab: 'plan' })

  for (const al of out) Object.assign(al, SUB[al.id] ?? {})
  return out.sort((x, y) => ORDER[x.tone] - ORDER[y.tone])
}
