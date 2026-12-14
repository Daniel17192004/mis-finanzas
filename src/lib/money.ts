/**
 * Utilidades de dinero. Todos los montos se manejan en CENTAVOS (enteros)
 * para evitar errores de redondeo con decimales.
 */

/** Agrega separador de miles con punto: 1234567 -> "1.234.567" */
function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * Formatea centavos al estilo es-EC: 123456 -> "$1.234,56".
 * Los negativos se muestran como "-$12,00".
 */
export function formatMoney(cents: number, opts: { decimals?: boolean } = {}): string {
  const showDecimals = opts.decimals ?? true
  const safe = Math.round(Number.isFinite(cents) ? cents : 0)
  const negative = safe < 0
  const abs = Math.abs(safe)
  let body: string
  if (showDecimals) {
    const whole = Math.floor(abs / 100)
    const frac = String(abs % 100).padStart(2, '0')
    body = `${groupThousands(String(whole))},${frac}`
  } else {
    body = groupThousands(String(Math.round(abs / 100)))
  }
  return `${negative ? '-' : ''}$${body}`
}

/** Convierte centavos a texto editable para un campo: 76740 -> "767,40" */
export function centsToInput(cents: number): string {
  const abs = Math.abs(Math.round(cents))
  const whole = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, '0')
  return `${cents < 0 ? '-' : ''}${whole},${frac}`
}

/**
 * Interpreta lo que escribe el usuario y devuelve centavos.
 * Acepta: "12", "12,5", "12,50", "1.234,56", "1234.56", "$ 1.234", "1,234.56".
 * Regla: si hay coma y punto, el último que aparece es el separador decimal.
 * Si solo hay coma, es decimal. Si solo hay punto(s): un único punto con 1-2
 * dígitos después es decimal; en otro caso son separadores de miles.
 * Devuelve null si el texto no es un número válido.
 */
export function parseMoney(input: string): number | null {
  if (typeof input !== 'string') return null
  let s = input.trim().replace(/\$/g, '').replace(/\s+/g, '')
  if (s === '') return null
  let negative = false
  if (s.startsWith('-')) {
    negative = true
    s = s.slice(1)
  }
  if (!/^[\d.,]+$/.test(s)) return null
  if (!/\d/.test(s)) return null

  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  let intPart: string
  let fracPart = ''

  if (lastComma >= 0 && lastDot >= 0) {
    const decIdx = Math.max(lastComma, lastDot)
    intPart = s.slice(0, decIdx)
    fracPart = s.slice(decIdx + 1)
    const thousandSep = decIdx === lastComma ? '.' : ','
    if (intPart.includes(decIdx === lastComma ? ',' : '.')) return null
    intPart = intPart.split(thousandSep).join('')
  } else if (lastComma >= 0) {
    if (s.indexOf(',') !== lastComma) return null
    intPart = s.slice(0, lastComma)
    fracPart = s.slice(lastComma + 1)
  } else if (lastDot >= 0) {
    const dots = s.split('.').length - 1
    const after = s.slice(lastDot + 1)
    if (dots === 1 && after.length <= 2) {
      intPart = s.slice(0, lastDot)
      fracPart = after
    } else {
      const groups = s.split('.')
      if (groups.slice(1).some((g) => g.length !== 3)) return null
      intPart = groups.join('')
    }
  } else {
    intPart = s
  }

  if (intPart === '') intPart = '0'
  if (!/^\d+$/.test(intPart)) return null
  if (fracPart !== '' && !/^\d+$/.test(fracPart)) return null
  if (fracPart.length > 2) return null

  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0') || '0')
  if (!Number.isSafeInteger(cents)) return null
  return negative ? -cents : cents
}

/** Formatea una proporción (0.853) como "85 %" (estilo es-EC con espacio). */
export function formatPercent(ratio: number, decimals = 0): string {
  if (!Number.isFinite(ratio)) return '0 %'
  const value = (ratio * 100).toFixed(decimals).replace('.', ',')
  return `${value} %`
}

/** Suma segura de centavos. */
export function sumCents(values: number[]): number {
  return values.reduce((acc, v) => acc + Math.round(v), 0)
}

/** Multiplica centavos por un porcentaje y redondea al centavo. */
export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100)
}
