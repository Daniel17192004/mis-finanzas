/**
 * CSV pensado para abrir en Excel con configuración regional de Ecuador:
 * separador ";" y decimales con coma. Incluye BOM para que respete tildes.
 */
export const CSV_SEPARATOR = ';'

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  if (/[";\n\r]/.test(s) || /^\s|\s$/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

/** Centavos como número para Excel: 123456 -> "1234,56" */
export function centsForCsv(cents: number): string {
  const neg = cents < 0
  const abs = Math.abs(Math.round(cents))
  return `${neg ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(CSV_SEPARATOR))
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
