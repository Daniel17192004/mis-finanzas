import { describe, expect, it } from 'vitest'
import { matchesSearch, monthInsights, type InsightExpense } from './insights'
import { goalProgress } from './goals'

const e = (date: string, concept: string, amountCents: number, kind: 'fijo' | 'variable' = 'variable'): InsightExpense => ({
  date,
  concept,
  amountCents,
  category: 'gusto',
  kind,
})

describe('monthInsights', () => {
  const list = [
    e('2026-06-01', 'Arriendo', 30000, 'fijo'),
    e('2026-06-20', 'Internet', 3000, 'fijo'),
    e('2026-06-03', 'Café', 300),
    e('2026-06-05', 'Café', 300),
    e('2026-06-08', 'Cena', 4000),
  ]
  it('proyecta el gasto del mes y lista los pagos que vienen', () => {
    const r = monthInsights(list, '2026-06', '2026-06-10')
    expect(r.spentSoFarCents).toBe(34600)
    expect(r.dailyAvgCents).toBe(460)
    // fijos 33000 + variables 4600/10*30 = 13800
    expect(r.projectedCents).toBe(46800)
    expect(r.upcoming.map((x) => x.concept)).toEqual(['Internet'])
    expect(r.upcomingCents).toBe(3000)
    expect(r.biggest?.concept).toBe('Arriendo')
    expect(r.topConcept).toEqual({ concept: 'Arriendo', cents: 30000, count: 1 })
    expect(r.daysLeft).toBe(21)
  })
  it('en un mes pasado todo ya ocurrió', () => {
    const r = monthInsights(list, '2026-06', '2026-08-02')
    expect(r.upcoming).toEqual([])
    expect(r.spentSoFarCents).toBe(37600)
    expect(r.projectedCents).toBe(37600)
    expect(r.daysLeft).toBe(0)
  })
})

describe('matchesSearch', () => {
  it('ignora tildes, mayúsculas y el orden de palabras', () => {
    expect(matchesSearch('Café de la esquina · Guayaquil', 'cafe guayaquil')).toBe(true)
    expect(matchesSearch('Supermaxi', 'super')).toBe(true)
    expect(matchesSearch('Supermaxi', 'netflix')).toBe(false)
    expect(matchesSearch('Lo que sea', '  ')).toBe(true)
  })
})

describe('goalProgress', () => {
  it('calcula cuánto ahorrar al mes para llegar a tiempo', () => {
    const p = goalProgress({ targetCents: 120000, savedCents: 20000, deadline: '2026-10' }, '2026-06-15')
    expect(p.monthsLeft).toBe(5)
    expect(p.monthlyNeededCents).toBe(20000)
    expect(p.ratio).toBeCloseTo(1 / 6)
    expect(p.late).toBe(false)
  })
  it('meta cumplida y meta atrasada', () => {
    expect(goalProgress({ targetCents: 1000, savedCents: 1500 }, '2026-06-01').done).toBe(true)
    const late = goalProgress({ targetCents: 1000, savedCents: 200, deadline: '2026-01' }, '2026-06-01')
    expect(late.late).toBe(true)
    expect(late.monthlyNeededCents).toBe(800)
  })
})
