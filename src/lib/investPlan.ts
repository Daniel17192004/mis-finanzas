import type { MarketSnapshot } from './market'

/**
 * Plan de inversión por perfil de riesgo (como lo arma un asesor: primero el perfil, luego
 * cuánto en cada tipo de inversión y en dónde). Los porcentajes son fijos por perfil: no
 * se cambian por adivinar el mercado; el mercado solo cambia los consejos de cómo aportar.
 */

export type Horizon = 'corto' | 'medio' | 'largo'
export type DropReaction = 'vendo' | 'espero' | 'compro'
export type Experience = 'nada' | 'algo' | 'mucha'
export type RiskProfile = 'conservador' | 'moderado' | 'arriesgado'

export interface RiskAnswers {
  /** Cuándo necesitarás este dinero: menos de 3 años, 3 a 5, más de 5. */
  horizon: Horizon
  /** Qué harías si tu inversión baja 20 % en un mes. */
  drop: DropReaction
  experience: Experience
}

export type BucketId = 'poliza' | 'fondo' | 'tesoro' | 'bolsa'

export interface Product {
  name: string
  /** Código para buscarlo en la app del bróker (ETFs). */
  ticker?: string
  detail: string
}

export interface PlanBucket {
  id: BucketId
  title: string
  risk: string
  pct: number
  monthlyCents: number
  why: string
  where: string
  products: Product[]
  careful: string
}

export interface InvestPlan {
  profile: RiskProfile
  profileText: string
  /** Si el monto es un ejemplo (todavía no te toca invertir). */
  example: boolean
  monthlyCents: number
  buckets: PlanBucket[]
  /** Consejos según el mercado de hoy. */
  notes: string[]
  /** Cada cuántos meses conviene mandar la parte del mundo al bróker (0 si no hay parte del mundo). */
  worldEveryMonths: number
}

const SCORE: Record<string, number> = { corto: 0, medio: 1, largo: 2, vendo: 0, espero: 1, compro: 2, nada: 0, algo: 1, mucha: 2 }

export function riskProfile(a: RiskAnswers): RiskProfile {
  if (a.horizon === 'corto') return 'conservador'
  const s = SCORE[a.horizon] + SCORE[a.drop] + SCORE[a.experience]
  if (s <= 2) return 'conservador'
  if (s <= 4) return 'moderado'
  return 'arriesgado'
}

/** Porcentajes por perfil (suman 100). */
export const ALLOCATION: Record<RiskProfile, Record<BucketId, number>> = {
  conservador: { poliza: 50, fondo: 25, tesoro: 15, bolsa: 10 },
  moderado: { poliza: 30, fondo: 25, tesoro: 10, bolsa: 35 },
  arriesgado: { poliza: 15, fondo: 15, tesoro: 0, bolsa: 70 },
}

const PROFILE_TEXT: Record<RiskProfile, string> = {
  conservador: 'Cuidas tu dinero ante todo. La mayor parte va a inversiones seguras y una parte pequeña a crecer.',
  moderado: 'Buscas un equilibrio: una base segura y una parte importante para crecer a largo plazo.',
  arriesgado: 'Aguantas caídas fuertes y piensas a largo plazo. La mayor parte va a la bolsa mundial para crecer.',
}

/** Lo mínimo razonable para mandar dinero a un bróker de afuera (la transferencia cuesta). */
export const WORLD_BATCH_CENTS = 500_00

const pct = (n: number) => `${n.toFixed(2).replace('.', ',').replace(/,00$/, '')} %`

function buckets(m: MarketSnapshot): Omit<PlanBucket, 'pct' | 'monthlyCents'>[] {
  return [
    {
      id: 'poliza',
      title: 'Póliza a plazo fijo',
      risk: 'Sin riesgo',
      why: `Tasa fija y asegurada. A 1 año pagan cerca de ${pct(m.ecuador.longDepositPct)}, más que la inflación (${pct(m.ecuador.inflationPct)}).`,
      where: 'Un banco cubierto por COSEDE. Pide la tasa en 2 o 3 y quédate con la mejor.',
      products: [
        { name: 'Póliza de 181 a 360 días', detail: 'A 181 días o más no pagas impuesto a la renta por los intereses.' },
        { name: 'Bancos grandes para comparar', detail: 'Pichincha, Guayaquil, Produbanco, Pacífico, Bolivariano, Internacional.' },
      ],
      careful: `No pongas más de $${m.ecuador.depositInsuranceUsd.toLocaleString('es-EC')} en un mismo banco (es lo que cubre el seguro). Las pólizas suelen pedir un mínimo (de $500 a $1.000): ahorra en tu cuenta hasta juntarlo.`,
    },
    {
      id: 'fondo',
      title: 'Fondo de inversión en Ecuador',
      risk: 'Bajo a medio',
      why: 'Profesionales invierten por ti y puedes aportar poco cada mes, de forma automática.',
      where: 'Desde la app o web de la administradora, con tu cédula.',
      products: [
        { name: 'Investo (Fideval)', detail: 'Desde $1. Elige un fondo de renta fija para empezar.' },
        { name: 'MI FONDO (Fiducia)', detail: 'Desde $25 al mes con débito automático.' },
      ],
      careful: 'No los cubre COSEDE. Lee la ficha del fondo: plazo mínimo, costo y qué pasa si retiras antes.',
    },
    {
      id: 'tesoro',
      title: 'Letras del Tesoro de EE.UU.',
      risk: 'Casi sin riesgo',
      why: `Le prestas al gobierno de EE.UU. a pocos meses. Rinden cerca de ${pct(m.world.treasury1yPct)} y las sacas cuando quieras.`,
      where: 'Con un bróker internacional (Interactive Brokers).',
      products: [{ name: 'iShares 0-3 Month Treasury Bond ETF', ticker: 'SGOV', detail: 'Fondo de letras del Tesoro a 0–3 meses. Se mueve muy poco.' }],
      careful: 'Mandar dinero al bróker cuesta (transferencia internacional): hazlo en montos grandes, no cada mes.',
    },
    {
      id: 'bolsa',
      title: 'Bolsa mundial (fondo de índice)',
      risk: 'Medio a alto',
      why: 'Compras un pedacito de miles de empresas de todo el mundo. Sube y baja, pero a largo plazo es lo que más ha crecido.',
      where: 'Con un bróker internacional (Interactive Brokers o Hapi). Programa la compra y no lo mires cada día.',
      products: [
        { name: 'Vanguard Total World Stock ETF', ticker: 'VT', detail: 'Unas 10.000 empresas de todo el mundo. Costo 0,06 % al año.' },
        { name: 'Vanguard S&P 500 ETF', ticker: 'VOO', detail: 'Las 500 empresas grandes de EE.UU. Costo 0,03 % al año. Alternativa a VT.' },
        { name: 'Vanguard FTSE All-World UCITS ETF (Acc)', ticker: 'VWRA', detail: 'Como VT, pero de Irlanda: conviene si vas a tener mucho dinero (ver abajo).' },
      ],
      careful:
        'Solo con dinero que no tocarás en 5 años o más. Desde Ecuador, a los ETF de EE.UU. (VT, VOO) les retienen 30 % de los dividendos, y si pasas de $60.000 podría aplicar el impuesto de herencia de EE.UU.: a partir de ahí, mejor VWRA.',
    },
  ]
}

const roundDown5 = (c: number) => Math.floor(c / 500) * 500

export function buildPlan(a: RiskAnswers, m: MarketSnapshot, monthlyCents: number): InvestPlan {
  const profile = riskProfile(a)
  const example = monthlyCents <= 0
  const total = example ? 100_00 : monthlyCents
  const alloc = { ...ALLOCATION[profile] }
  const notes: string[] = []

  // Plata que necesitas en menos de 3 años no va a la bolsa.
  if (a.horizon === 'corto' && alloc.bolsa > 0) {
    alloc.poliza += alloc.bolsa
    alloc.bolsa = 0
    notes.push('Como necesitarás el dinero en menos de 3 años, no va nada a la bolsa: una caída podría agarrarte justo cuando lo necesitas.')
  }

  const list = buckets(m)
    .map((b) => ({ ...b, pct: alloc[b.id], monthlyCents: 0 }))
    .filter((b) => b.pct > 0)
  // Montos redondeados a $5; lo que sobra del redondeo va a la póliza (la parte segura).
  for (const b of list) b.monthlyCents = roundDown5((total * b.pct) / 100)
  const used = list.reduce((s, b) => s + b.monthlyCents, 0)
  const poliza = list.find((b) => b.id === 'poliza')
  if (poliza) poliza.monthlyCents += total - used

  const worldMonthly = list.filter((b) => b.id === 'tesoro' || b.id === 'bolsa').reduce((s, b) => s + b.monthlyCents, 0)
  const worldEveryMonths = worldMonthly > 0 ? Math.max(1, Math.ceil(WORLD_BATCH_CENTS / worldMonthly)) : 0
  if (worldEveryMonths > 1) {
    notes.push(
      `La parte para afuera es poca cada mes: guárdala en tu cuenta y mándala al bróker cada ${worldEveryMonths} meses (unos $500), así la transferencia no se come tu ganancia.`,
    )
  }

  // Consejos según el mercado (no cambian los porcentajes).
  const w = m.world
  if (alloc.bolsa > 0) {
    if (w.sp500FromHighPct <= -20) {
      notes.push(`La bolsa de EE.UU. cayó ${pct(-w.sp500FromHighPct)} desde su récord. Si tu plan es a largo plazo, seguir aportando ahora compra más barato. No vendas por miedo.`)
    } else if (w.sp500FromHighPct <= -10) {
      notes.push(`La bolsa está ${pct(-w.sp500FromHighPct)} bajo su récord: aportar de a poco cada mes aprovecha precios más bajos. No metas todo de golpe.`)
    }
    if (w.sp500ForwardPe >= 22) notes.push('La bolsa está cara comparada con su historia: sigue aportando de a poco, sin poner de golpe dinero que tenías guardado.')
  }
  if (alloc.tesoro > 0 && w.treasury1yPct > m.ecuador.longDepositPct) {
    notes.push(`Hoy las letras del Tesoro de EE.UU. (${pct(w.treasury1yPct)}) pagan más que una póliza a 1 año (${pct(m.ecuador.longDepositPct)}), y casi sin riesgo.`)
  }
  if (w.fedTrend === 'sube') notes.push('Las tasas están subiendo: en pólizas prefiere plazos de 181 días, para renovar luego a una tasa mejor.')
  if (w.fedTrend === 'baja') notes.push('Las tasas están bajando: una póliza a 1 año o más te asegura la tasa de hoy.')
  if (m.ecuador.countryRisk >= 1000) notes.push('El riesgo país está alto: reparte tus pólizas en varios bancos y no pases del monto asegurado en ninguno.')

  return { profile, profileText: PROFILE_TEXT[profile], example, monthlyCents: total, buckets: list, notes, worldEveryMonths }
}
