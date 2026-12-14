/**
 * Saca el texto de un PDF (estado de cuenta) línea por línea, en el teléfono.
 * pdf.js se carga solo cuando se usa (no pesa al abrir la app). Se usa la versión
 * "legacy" porque funciona en iPhones más viejos. Ni el PDF ni su clave se guardan.
 */

export interface TextPiece {
  str: string
  x: number
  y: number
  width: number
  height: number
}

/** Une los pedazos de texto en líneas: mismo alto (y) y ordenados de izquierda a derecha. */
export function groupLines(pieces: TextPiece[]): string[] {
  const items = pieces.filter((p) => p.str.trim() !== '')
  // De arriba hacia abajo (en PDF la y crece hacia arriba).
  items.sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: TextPiece[][] = []
  for (const it of items) {
    const tol = Math.max(2, (it.height || 10) * 0.45)
    const row = rows.find((r) => Math.abs(r[0].y - it.y) <= tol)
    if (row) row.push(it)
    else rows.push([it])
  }
  rows.sort((a, b) => b[0].y - a[0].y)
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x)
    let line = ''
    let end = -Infinity
    for (const it of row) {
      const gap = it.x - end
      if (line && gap > Math.max(1, (it.height || 10) * 0.15)) line += gap > (it.height || 10) * 1.5 ? '   ' : ' '
      line += it.str
      end = it.x + it.width
    }
    return line.replace(/\s+$/, '')
  })
}

export class PdfPasswordError extends Error {
  /** true: la clave que se escribió no es la correcta. */
  readonly wrong: boolean
  constructor(wrong: boolean) {
    super(wrong ? 'La clave no es correcta.' : 'Este PDF tiene clave.')
    this.name = 'PdfPasswordError'
    this.wrong = wrong
  }
}

const MAX_PAGES = 40

export async function readPdfLines(data: ArrayBuffer, password?: string): Promise<string[]> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({
    data: new Uint8Array(data.slice(0)),
    password: password || undefined,
    disableFontFace: true,
    useSystemFonts: false,
  })
  let doc
  try {
    doc = await task.promise
  } catch (e) {
    if (e instanceof pdfjs.PasswordException) {
      throw new PdfPasswordError(e.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD)
    }
    if (e instanceof pdfjs.InvalidPDFException) throw new Error('El archivo no es un PDF válido.', { cause: e })
    throw e
  }
  try {
    const lines: string[] = []
    const pages = Math.min(doc.numPages, MAX_PAGES)
    for (let n = 1; n <= pages; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const pieces: TextPiece[] = []
      for (const it of content.items) {
        if (!('str' in it)) continue
        pieces.push({ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width, height: it.height || Math.abs(it.transform[3]) })
      }
      lines.push(...groupLines(pieces))
      page.cleanup()
    }
    return lines
  } finally {
    void task.destroy()
  }
}
