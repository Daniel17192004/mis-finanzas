import { describe, expect, it } from 'vitest'
import { buildSmartAlerts, type AlertInput } from './smartAlerts'
import { analyzeInvestment } from './investAgent'
import { MARKET } from './market'

const fmt = (c: number) => `$${(c / 100).toFixed(2)}`
const agentReady = analyzeInvestment({ emergencyMonths: 4, recommendedMonths: 3, debts: [], cuotas: 'ok', freeCents: 20000 }, MARKET, MARKET.asOf)
const base: AlertInput = {
  today: '2026-12-14',
  upcoming: [],
  availableCents: 10000,
  cuotasLevel: 'ok',
  cuotasNextCents: 0,
  cuotasThisCents: 0,
  goals: [],
  agent: agentReady,
  market: MARKET,
}

describe('avisos y recomendaciones', () => {
  it('avisa los pagos de los próximos 3 días y no los lejanos', () => {
    const r = buildSmartAlerts(
      {
        ...base,
        upcoming: [
          { concept: 'Internet', date: '2026-12-15', amountCents: 3000 },
          { concept: 'Luz', date: '2026-12-28', amountCents: 2000 },
        ],
      },
      fmt,
    )
    const p = r.find((a) => a.id === 'pagos')!
    expect(p.title).toBe('Internet: se paga mañana')
    expect(p.detail).toContain('$30.00')
    expect(p.tone).toBe('atento')
  })
  it('un pago con el mes en rojo es urgente y va primero', () => {
    const r = buildSmartAlerts({ ...base, availableCents: -100, upcoming: [{ concept: 'Arriendo', date: '2026-12-14', amountCents: 30000 }] }, fmt)
    expect(r[0].id).toBe('pagos')
    expect(r[0].tone).toBe('urgente')
    expect(r[0].title).toMatch(/hoy/)
  })
  it('cuotas en peligro y cuotas que bajan', () => {
    const r = buildSmartAlerts({ ...base, cuotasLevel: 'peligro', cuotasThisCents: 30000, cuotasNextCents: 20000 }, fmt)
    expect(r.find((a) => a.id === 'cuotas')?.tone).toBe('urgente')
    expect(r.find((a) => a.id === 'cuotas-bajan')?.title).toContain('$100.00')
  })
  it('metas atrasadas y cuánto apartar', () => {
    const r = buildSmartAlerts(
      {
        ...base,
        goals: [
          { name: 'Viaje', late: true, monthlyNeededCents: 500, done: false },
          { name: 'Carro', late: false, monthlyNeededCents: 20000, done: false },
        ],
      },
      fmt,
    )
    expect(r.find((a) => a.id === 'meta-atrasada')?.title).toContain('Viaje')
    expect(r.find((a) => a.id === 'meta')?.title).toContain('Carro')
  })
  it('incluye la recomendación del agente y el mercado', () => {
    const r = buildSmartAlerts(base, fmt)
    expect(r.find((a) => a.id === 'invertir')?.title).toMatch(/listo para invertir/)
    expect(r.some((a) => a.id === 'fed')).toBe(true)
    const crash = buildSmartAlerts(
      {
        ...base,
        market: {
          ...MARKET,
          world: { ...MARKET.world, sp500FromHighPct: -25 },
          ecuador: { ...MARKET.ecuador, countryRisk: 1300, countryRiskPrev: 1100 },
        },
      },
      fmt,
    )
    expect(crash.some((a) => a.id === 'bolsa')).toBe(true)
    expect(crash.some((a) => a.id === 'riesgo-pais')).toBe(true)
  })
})
