import { parseMoney } from './money'

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const ok = <T,>(value: T): Result<T> => ({ ok: true, value })
const fail = <T,>(error: string): Result<T> => ({ ok: false, error })

/** Máximo permitido para un monto: $10.000.000,00 */
export const MAX_AMOUNT_CENTS = 1_000_000_000

export function validateAmount(
  text: string,
  opts: { label?: string; allowZero?: boolean } = {},
): Result<number> {
  const label = opts.label ?? 'El monto'
  if (text.trim() === '') return fail(`${label} es obligatorio.`)
  const cents = parseMoney(text)
  if (cents === null) return fail(`${label} no es un número válido. Usa, por ejemplo, 12,50.`)
  if (cents < 0) return fail(`${label} no puede ser negativo.`)
  if (cents === 0 && !opts.allowZero) return fail(`${label} debe ser mayor a $0.`)
  if (cents > MAX_AMOUNT_CENTS) return fail(`${label} es demasiado grande.`)
  return ok(cents)
}

export function validateText(text: string, label: string, maxLength = 60): Result<string> {
  const v = text.trim()
  if (v === '') return fail(`${label} es obligatorio.`)
  if (v.length > maxLength) return fail(`${label} puede tener máximo ${maxLength} caracteres.`)
  return ok(v)
}

/** Tasa anual en %, acepta "16,5" o "16.5". Rango 0 a 100. */
export function validateRate(text: string): Result<number> {
  const t = text.trim().replace('%', '').trim()
  if (t === '') return fail('La tasa anual es obligatoria. Si no cobra interés, escribe 0.')
  if (!/^-?\d+([.,]\d{1,2})?$/.test(t)) return fail('La tasa no es válida. Usa, por ejemplo, 16,5.')
  const n = Number(t.replace(',', '.'))
  if (n < 0) return fail('La tasa no puede ser negativa.')
  if (n > 100) return fail('La tasa anual no puede ser mayor a 100 %.')
  return ok(n)
}

export function validateDate(iso: string): Result<string> {
  if (!iso) return fail('La fecha es obligatoria.')
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return fail('La fecha no es válida.')
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(y, mo - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return fail('La fecha no es válida.')
  if (y < 2000 || y > 2100) return fail('La fecha está fuera de rango.')
  return ok(iso)
}

export function validateDay(text: string): Result<number> {
  const t = text.trim()
  if (t === '') return fail('El día del mes es obligatorio.')
  if (!/^\d{1,2}$/.test(t)) return fail('El día debe ser un número de 1 a 31.')
  const n = Number(t)
  if (n < 1 || n > 31) return fail('El día debe ser un número de 1 a 31.')
  return ok(n)
}

export function validateInteger(text: string, label: string, min: number, max: number): Result<number> {
  const t = text.trim()
  if (t === '') return fail(`${label} es obligatorio.`)
  if (!/^-?\d+$/.test(t)) return fail(`${label} debe ser un número entero.`)
  const n = Number(t)
  if (n < min) return fail(min === 0 ? `${label} no puede ser negativo.` : `${label} debe ser al menos ${min}.`)
  if (n > max) return fail(`${label} no puede ser mayor a ${max}.`)
  return ok(n)
}
