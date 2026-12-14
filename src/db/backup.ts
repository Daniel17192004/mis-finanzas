import { TABLE_NAMES, type FinanzasDB, type TableName } from './schema'
import { centsForCsv, toCsv } from '../lib/csv'
import { CATEGORY_SINGULAR, type Category } from '../lib/types'
import { MOVEMENT_LABEL } from '../lib/bankEmails'

export const BACKUP_APP = 'mis-finanzas'
export const BACKUP_VERSION = 1

export interface BackupFile {
  app: typeof BACKUP_APP
  version: number
  exportedAt: string
  data: Record<TableName, unknown[]>
}

export async function exportBackup(database: FinanzasDB): Promise<BackupFile> {
  const data = {} as Record<TableName, unknown[]>
  await database.transaction('r', TABLE_NAMES.map((t) => database.table(t)), async () => {
    for (const t of TABLE_NAMES) data[t] = await database.table(t).toArray()
  })
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Revisa que el archivo sea un respaldo válido de esta app. Devuelve el error en español o null. */
export function validateBackup(raw: unknown): string | null {
  if (!isObj(raw)) return 'El archivo no es un respaldo válido.'
  if (raw.app !== BACKUP_APP) return 'Este archivo no es un respaldo de Olivo.'
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    return 'El respaldo es de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.'
  }
  if (!isObj(raw.data)) return 'El respaldo está incompleto.'
  for (const t of TABLE_NAMES) {
    const rows = raw.data[t]
    if (rows === undefined) continue
    if (!Array.isArray(rows) || !rows.every(isObj)) return `El respaldo está dañado (tabla ${t}).`
  }
  const settings = raw.data.settings
  if (!Array.isArray(settings) || !settings.some((s) => isObj(s) && s.id === 'app')) {
    return 'El respaldo no tiene la configuración de la app.'
  }
  const money = (rows: unknown, field: string) =>
    Array.isArray(rows) && rows.every((r) => isObj(r) && Number.isInteger(r[field]))
  if (!money(raw.data.expenses ?? [], 'amountCents')) return 'El respaldo tiene gastos con montos inválidos.'
  if (!money(raw.data.debts ?? [], 'balanceCents')) return 'El respaldo tiene deudas con saldos inválidos.'
  return null
}

/** Reemplaza TODOS los datos por los del respaldo (en una sola transacción). */
export async function importBackup(database: FinanzasDB, raw: unknown): Promise<void> {
  const error = validateBackup(raw)
  if (error) throw new Error(error)
  const file = raw as BackupFile
  await database.transaction('rw', TABLE_NAMES.map((t) => database.table(t)), async () => {
    for (const t of TABLE_NAMES) {
      await database.table(t).clear()
      const rows = file.data[t]
      if (rows?.length) await database.table(t).bulkAdd(rows)
    }
  })
}

export async function exportExpensesCsv(database: FinanzasDB): Promise<string> {
  const expenses = await database.expenses.orderBy('date').toArray()
  return toCsv(
    ['Fecha', 'Mes', 'Concepto', 'Categoría', 'Tipo', 'Monto (USD)', 'Movimiento', 'Comercio o persona', 'Lugar', 'Hora', 'Banco y cuenta'],
    expenses.map((e) => [
      e.date,
      e.month,
      e.concept,
      CATEGORY_SINGULAR[e.category as Category],
      e.kind === 'fijo' ? 'Fijo' : 'Variable',
      centsForCsv(e.amountCents),
      e.detail ? MOVEMENT_LABEL[e.detail.type] : '',
      e.detail?.counterparty ?? '',
      e.detail?.place ?? '',
      e.detail?.time ?? '',
      [e.detail?.bank, e.detail?.account].filter(Boolean).join(' '),
    ]),
  )
}

/** Descarga un archivo en el navegador (en iPhone abre la hoja de compartir/guardar). */
export function downloadFile(filename: string, content: BlobPart, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
