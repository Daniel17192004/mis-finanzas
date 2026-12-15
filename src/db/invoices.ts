import type { FinanzasDB, Invoice } from './schema'
import { suggestRubro, type ParsedInvoice, type SriCategory } from '../lib/sriInvoice'

/**
 * Guarda facturas nuevas con su rubro sugerido. Si la factura ya estaba, no se toca
 * (se respeta el rubro que el usuario eligió). `emailIds`: correos ya revisados, para no abrirlos otra vez.
 */
export async function saveInvoices(
  database: FinanzasDB,
  parsed: ParsedInvoice[],
  source: Invoice['source'],
  emailIds: string[] = [],
): Promise<{ added: number; existing: number }> {
  return database.transaction('rw', database.invoices, database.importedEmails, async () => {
    let added = 0
    let existing = 0
    const seen = new Set<string>()
    for (const p of parsed) {
      if (seen.has(p.id) || (await database.invoices.get(p.id))) {
        existing++
        continue
      }
      seen.add(p.id)
      await database.invoices.add({ ...p, category: suggestRubro(p.supplier, p.items), source, createdAt: Date.now() })
      added++
    }
    const now = Date.now()
    if (emailIds.length) await database.importedEmails.bulkPut(emailIds.map((id) => ({ id: `sri:${id}`, at: now })))
    return { added, existing }
  })
}

/** Cambia el rubro de una factura. Con `sameSupplier`, también el de las otras facturas de ese proveedor (RUC). */
export async function setInvoiceCategory(database: FinanzasDB, id: string, category: SriCategory, sameSupplier = false): Promise<number> {
  return database.transaction('rw', database.invoices, async () => {
    const inv = await database.invoices.get(id)
    if (!inv) return 0
    if (!sameSupplier) {
      await database.invoices.update(id, { category })
      return 1
    }
    return database.invoices.filter((i) => i.ruc === inv.ruc).modify({ category })
  })
}

export async function deleteInvoice(database: FinanzasDB, id: string): Promise<void> {
  await database.invoices.delete(id)
}
