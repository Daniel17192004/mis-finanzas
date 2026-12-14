import { describe, expect, it } from 'vitest'
import { analyzeInvestment, futureValue, type PersonalInput } from './investAgent'
import { MARKET, daysBetween, type MarketSnapshot } from './market'

const ready: PersonalInput = { emergencyMonths: 4, recommendedMonths: 3, debts: [], cuotas: 'ok', freeCents: 30000 }
const today = MARKET.asOf

describe('agente de inversión', () => {
  it('con la base en orden y pólizas que le ganan a la inflación, dice que inviertas', () => {
    const r = analyzeInvestment(ready, MARKET, today)
    expect(r.verdict).toBe('invierte')
    expect(r.monthlyCents).toBe(15000)
    expect(r.ideas).toHaveLength(3)
    expect(r.signals.find((s) => s.id === 'real')?.tone).toBe('bien')
    expect(r.signals.some((s) => s.scope === 'mundo')).toBe(true)
  })
  it('una deuda cara va primero', () => {
    const r = analyzeInvestment({ ...ready, debts: [{ creditor: 'Tarjeta', balanceCents: 50000, annualRatePct: 16.5 }] }, MARKET, today)
    expect(r.verdict).toBe('primero')
    expect(r.summary).toMatch(/Tarjeta/)
    expect(r.monthlyCents).toBe(0)
  })
  it('una deuda barata no bloquea', () => {
    const r = analyzeInvestment({ ...ready, debts: [{ creditor: 'Familia', balanceCents: 50000, annualRatePct: 0 }] }, MARKET, today)
    expect(r.verdict).toBe('invierte')
  })
  it('sin fondo de emergencia, primero el fondo y dónde guardarlo', () => {
    const r = analyzeInvestment({ ...ready, emergencyMonths: 1 }, MARKET, today)
    expect(r.verdict).toBe('primero')
    expect(r.summary).toMatch(/fondo de emergencia/)
    expect(r.ideas[0].text).toMatch(/póliza corta/)
  })
  it('cuotas en peligro o sin sobrante, primero eso', () => {
    expect(analyzeInvestment({ ...ready, cuotas: 'peligro' }, MARKET, today).verdict).toBe('primero')
    expect(analyzeInvestment({ ...ready, freeCents: 0 }, MARKET, today).summary).toMatch(/presupuesto/)
  })
  it('datos viejos: espera', () => {
    expect(daysBetween('2026-12-14', '2027-02-20')).toBe(68)
    const r = analyzeInvestment(ready, MARKET, '2027-02-20')
    expect(r.stale).toBe(true)
    expect(r.verdict).toBe('espera')
  })
  it('si nada seguro le gana a la inflación, espera', () => {
    const m: MarketSnapshot = { ...MARKET, ecuador: { ...MARKET.ecuador, inflationPct: 9 }, world: { ...MARKET.world, usInflationPct: 8 } }
    const r = analyzeInvestment(ready, m, today)
    expect(r.verdict).toBe('espera')
    expect(r.signals.find((s) => s.id === 'real')?.tone).toBe('mal')
  })
  it('riesgo país alto se marca en rojo y recuerda el seguro de depósitos', () => {
    const m: MarketSnapshot = { ...MARKET, ecuador: { ...MARKET.ecuador, countryRisk: 1500, countryRiskPrev: 1200 } }
    const s = analyzeInvestment(ready, m, today).signals.find((x) => x.id === 'riesgo')!
    expect(s.tone).toBe('mal')
    expect(s.title).toMatch(/alto.*subiendo/)
    expect(s.detail).toMatch(/32\.000/)
  })
})

describe('calculadora de interés compuesto', () => {
  it('sin interés solo suma', () => {
    expect(futureValue(10000, 5000, 0, 1)).toEqual({ totalCents: 70000, contributedCents: 70000, gainCents: 0 })
  })
  it('con interés crece más que lo aportado', () => {
    const r = futureValue(0, 10000, 6, 10)
    expect(r.contributedCents).toBe(1200000)
    // $100 al mes al 6 % por 10 años ≈ $16.387,93
    expect(r.totalCents).toBeGreaterThan(1638000)
    expect(r.totalCents).toBeLessThan(1640000)
  })
})
