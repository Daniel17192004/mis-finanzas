import { describe, expect, it } from 'vitest'
import { ALLOCATION, buildPlan, riskProfile, type RiskAnswers } from './investPlan'
import { MARKET, type MarketSnapshot } from './market'

const m: MarketSnapshot = {
  ...MARKET,
  world: { ...MARKET.world, sp500FromHighPct: -5, sp500ForwardPe: 18, fedTrend: 'estable', treasury1yPct: 4, treasury10yPct: 4.5 },
  ecuador: { ...MARKET.ecuador, longDepositPct: 6, countryRisk: 600 },
}

const ans = (horizon: RiskAnswers['horizon'], drop: RiskAnswers['drop'], experience: RiskAnswers['experience']): RiskAnswers => ({ horizon, drop, experience })

describe('riskProfile', () => {
  it('clasifica por puntaje', () => {
    expect(riskProfile(ans('medio', 'vendo', 'nada'))).toBe('conservador')
    expect(riskProfile(ans('largo', 'espero', 'nada'))).toBe('moderado')
    expect(riskProfile(ans('largo', 'compro', 'algo'))).toBe('arriesgado')
  })
  it('plazo corto siempre es conservador', () => {
    expect(riskProfile(ans('corto', 'compro', 'mucha'))).toBe('conservador')
  })
})

describe('buildPlan', () => {
  it('los porcentajes de cada perfil suman 100', () => {
    for (const a of Object.values(ALLOCATION)) expect(Object.values(a).reduce((s, n) => s + n, 0)).toBe(100)
  })

  it('reparte el monto completo, en múltiplos de $5 salvo la póliza', () => {
    const p = buildPlan(ans('largo', 'espero', 'algo'), m, 237_00)
    expect(p.profile).toBe('moderado')
    expect(p.buckets.reduce((s, b) => s + b.monthlyCents, 0)).toBe(237_00)
    for (const b of p.buckets.filter((x) => x.id !== 'poliza')) expect(b.monthlyCents % 500).toBe(0)
    expect(p.example).toBe(false)
  })

  it('sin monto usa un ejemplo de $100', () => {
    const p = buildPlan(ans('largo', 'espero', 'algo'), m, 0)
    expect(p.example).toBe(true)
    expect(p.monthlyCents).toBe(100_00)
  })

  it('con plazo corto no pone nada en la bolsa', () => {
    const p = buildPlan(ans('corto', 'compro', 'mucha'), m, 200_00)
    expect(p.buckets.find((b) => b.id === 'bolsa')).toBeUndefined()
    expect(p.buckets.reduce((s, b) => s + b.pct, 0)).toBe(100)
    expect(p.notes.some((n) => n.includes('menos de 3 años'))).toBe(true)
  })

  it('el perfil arriesgado no tiene letras del Tesoro y casi todo va a la bolsa', () => {
    const p = buildPlan(ans('largo', 'compro', 'mucha'), m, 1000_00)
    expect(p.buckets.map((b) => b.id)).toEqual(['poliza', 'fondo', 'bolsa'])
    expect(p.buckets.find((b) => b.id === 'bolsa')?.monthlyCents).toBe(700_00)
  })

  it('si la parte de afuera es poca, sugiere juntarla', () => {
    const p = buildPlan(ans('largo', 'espero', 'algo'), m, 100_00) // 45 % afuera = $45 al mes
    expect(p.worldEveryMonths).toBe(12)
    const big = buildPlan(ans('largo', 'compro', 'mucha'), m, 1000_00)
    expect(big.worldEveryMonths).toBe(1)
  })

  it('da consejos según el mercado', () => {
    const caida = buildPlan(ans('largo', 'espero', 'algo'), { ...m, world: { ...m.world, sp500FromHighPct: -25, treasury1yPct: 7, fedTrend: 'baja' } }, 300_00)
    expect(caida.notes.some((n) => n.includes('No vendas por miedo'))).toBe(true)
    expect(caida.notes.some((n) => n.includes('pagan más que una póliza'))).toBe(true)
    expect(caida.notes.some((n) => n.includes('te asegura la tasa'))).toBe(true)
    const tranquilo = buildPlan(ans('largo', 'espero', 'algo'), m, 2000_00)
    expect(tranquilo.notes).toEqual([])
  })
})
