/** Manejo de meses con claves "AAAA-MM" en hora local. */

export type MonthKey = string

const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const pad = (n: number) => String(n).padStart(2, '0')

export function monthKeyOf(date: Date): MonthKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

export function currentMonthKey(now: Date = new Date()): MonthKey {
  return monthKeyOf(now)
}

export function parseMonthKey(key: MonthKey): { year: number; month: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(key)
  if (!m) throw new Error(`Mes inválido: ${key}`)
  const year = Number(m[1])
  const month = Number(m[2])
  if (month < 1 || month > 12) throw new Error(`Mes inválido: ${key}`)
  return { year, month }
}

export function addMonths(key: MonthKey, n: number): MonthKey {
  const { year, month } = parseMonthKey(key)
  const total = year * 12 + (month - 1) + n
  const y = Math.floor(total / 12)
  const m = total - y * 12 + 1
  return `${y}-${pad(m)}`
}

export const prevMonth = (key: MonthKey) => addMonths(key, -1)
export const nextMonth = (key: MonthKey) => addMonths(key, 1)

/** Últimos n meses terminando en `key` (incluido), del más antiguo al más reciente. */
export function lastNMonths(key: MonthKey, n: number): MonthKey[] {
  const out: MonthKey[] = []
  for (let i = n - 1; i >= 0; i--) out.push(addMonths(key, -i))
  return out
}

export function daysInMonth(key: MonthKey): number {
  const { year, month } = parseMonthKey(key)
  return new Date(year, month, 0).getDate()
}

/** Fecha ISO "AAAA-MM-DD" para un día del mes (se ajusta si el mes es más corto). */
export function dateInMonth(key: MonthKey, day: number): string {
  const d = Math.min(Math.max(1, Math.trunc(day)), daysInMonth(key))
  return `${key}-${pad(d)}`
}

/** "diciembre 2026" */
export function monthLabel(key: MonthKey): string {
  const { year, month } = parseMonthKey(key)
  return `${MONTHS_LONG[month - 1]} ${year}`
}

/** "dic" o "dic 26" */
export function monthShort(key: MonthKey, withYear = false): string {
  const { year, month } = parseMonthKey(key)
  return withYear ? `${MONTHS_SHORT[month - 1]} ${String(year).slice(2)}` : MONTHS_SHORT[month - 1]
}

/** Fecha local de hoy en formato ISO "AAAA-MM-DD". */
export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Mes de una fecha ISO "AAAA-MM-DD". */
export function monthOfISO(iso: string): MonthKey {
  return iso.slice(0, 7)
}

/** "14 dic" a partir de "2026-12-14" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS_SHORT[m - 1]}`
}

/** Compara dos claves de mes. */
export function compareMonths(a: MonthKey, b: MonthKey): number {
  return a < b ? -1 : a > b ? 1 : 0
}
