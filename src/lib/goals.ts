import { addMonths, compareMonths, monthOfISO, type MonthKey } from './months'

export interface GoalLike {
  targetCents: number
  savedCents: number
  /** Mes en que quieres tenerla (opcional). */
  deadline?: MonthKey
}

export interface GoalProgress {
  ratio: number
  remainingCents: number
  done: boolean
  /** Meses que faltan hasta la fecha límite, contando el actual. */
  monthsLeft: number | null
  /** Cuánto ahorrar cada mes para llegar a tiempo. */
  monthlyNeededCents: number | null
  /** true si la fecha ya pasó y no se cumplió. */
  late: boolean
}

export function goalProgress(g: GoalLike, today: string): GoalProgress {
  const remainingCents = Math.max(0, g.targetCents - g.savedCents)
  const done = g.targetCents > 0 && remainingCents === 0
  const ratio = g.targetCents > 0 ? Math.min(1, g.savedCents / g.targetCents) : 0
  if (!g.deadline || done) return { ratio, remainingCents, done, monthsLeft: null, monthlyNeededCents: null, late: false }
  const now = monthOfISO(today)
  if (compareMonths(g.deadline, now) < 0) return { ratio, remainingCents, done, monthsLeft: 0, monthlyNeededCents: remainingCents, late: true }
  let monthsLeft = 1
  for (let m = now; compareMonths(m, g.deadline) < 0 && monthsLeft < 600; m = addMonths(m, 1)) monthsLeft++
  return { ratio, remainingCents, done, monthsLeft, monthlyNeededCents: Math.ceil(remainingCents / monthsLeft), late: false }
}
