import type ExcelJS from 'exceljs'
import type { Debt, DebtPayment, Expense, ExtraIncome, FundMovement, MonthIncome, RecurringExpense } from '../db/schema'
import type { Diagnosis } from '../lib/advisor'
import { HEALTH_LABEL } from '../lib/advisor'
import { monthLabel } from '../lib/months'
import { CATEGORY_LABEL, CATEGORIES, type BudgetRule } from '../lib/types'

/** Todo lo que va al reporte de Excel. */
export interface ExportData {
  generatedAt: Date
  name: string
  username: string
  rule: BudgetRule
  currentMonth: string
  monthIncomes: MonthIncome[]
  extraIncomes: ExtraIncome[]
  expenses: Expense[]
  recurring: RecurringExpense[]
  debts: Debt[]
  debtPayments: DebtPayment[]
  fundMovements: FundMovement[]
  emergency: { savedCents: number; targetCents: number; months: number }
  diagnosis: Diagnosis
}

// Paleta Olivo
const C = {
  black: 'FF151513',
  ink2: 'FF3A3A35',
  muted: 'FF7A776C',
  olive: 'FF56652A',
  oliveLight: 'FFA9BA6C',
  oliveSoft: 'FFEEF1E2',
  wine: 'FF7A1F2E',
  wineSoft: 'FFF6E6E9',
  warn: 'FF9A6A12',
  warnSoft: 'FFFBF1DD',
  cream: 'FFF6F5F1',
  line: 'FFE6E3DA',
  white: 'FFFFFFFF',
}
const MONEY = '"$"#,##0.00;[Red]-"$"#,##0.00'
const PCT = '0.0%'
const DATE = 'dd/mm/yyyy'
const FONT = 'Calibri'

const money = (cents: number) => Math.round(cents) / 100
const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const fill = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const thin = (argb = C.line): Partial<ExcelJS.Borders> => ({
  top: { style: 'thin', color: { argb } },
  bottom: { style: 'thin', color: { argb } },
  left: { style: 'thin', color: { argb } },
  right: { style: 'thin', color: { argb } },
})

/** Banda de título con el nombre de la hoja. */
function banner(ws: ExcelJS.Worksheet, cols: number, title: string, subtitle: string) {
  ws.mergeCells(1, 1, 1, cols)
  ws.mergeCells(2, 1, 2, cols)
  const t = ws.getCell(1, 1)
  t.value = title
  t.font = { name: FONT, size: 18, bold: true, color: { argb: C.white } }
  t.fill = fill(C.black)
  t.alignment = { vertical: 'middle', indent: 1 }
  ws.getRow(1).height = 34
  const s = ws.getCell(2, 1)
  s.value = subtitle
  s.font = { name: FONT, size: 10, italic: true, color: { argb: C.white } }
  s.fill = fill(C.olive)
  s.alignment = { vertical: 'middle', indent: 1 }
  ws.getRow(2).height = 20
  for (let c = 1; c <= cols; c++) {
    ws.getCell(1, c).fill = fill(C.black)
    ws.getCell(2, c).fill = fill(C.olive)
  }
}

/** Encabezado de tabla en la fila indicada. */
function header(ws: ExcelJS.Worksheet, row: number, labels: string[], color = C.black) {
  const r = ws.getRow(row)
  labels.forEach((l, i) => {
    const cell = r.getCell(i + 1)
    cell.value = l
    cell.font = { name: FONT, bold: true, color: { argb: C.white }, size: 11 }
    cell.fill = fill(color)
    cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center', wrapText: true }
    cell.border = thin(color)
  })
  r.height = 24
}

/** Filas de datos con rayas suaves y bordes. */
function zebra(ws: ExcelJS.Worksheet, from: number, to: number, cols: number) {
  for (let r = from; r <= to; r++) {
    for (let c = 1; c <= cols; c++) {
      const cell = ws.getCell(r, c)
      if ((r - from) % 2 === 1) cell.fill = fill(C.cream)
      cell.border = thin()
      cell.font = { name: FONT, size: 11, color: { argb: C.black }, ...(cell.font ?? {}) }
      cell.alignment = { vertical: 'middle', ...(cell.alignment ?? {}) }
    }
  }
}

/** Fila de totales. */
function totals(ws: ExcelJS.Worksheet, row: number, cols: number, color = C.olive) {
  for (let c = 1; c <= cols; c++) {
    const cell = ws.getCell(row, c)
    cell.font = { name: FONT, bold: true, color: { argb: C.white } }
    cell.fill = fill(color)
    cell.border = thin(color)
  }
  ws.getRow(row).height = 22
}

function setWidths(ws: ExcelJS.Worksheet, widths: number[]) {
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w))
}

function finish(ws: ExcelJS.Worksheet, headerRow: number, tab: string) {
  ws.views = [{ state: 'frozen', ySplit: headerRow, showGridLines: false }]
  ws.properties.tabColor = { argb: tab }
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } }
  ws.headerFooter = { oddFooter: '&L&8Olivo · Tu dinero en paz&R&8Página &P de &N' }
}

/** Arma el libro de Excel completo (se usa en el navegador y en las pruebas). */
export function buildWorkbook(Excel: typeof ExcelJS, d: ExportData): ExcelJS.Workbook {
  const wb = new Excel.Workbook()
  wb.creator = 'Olivo'
  wb.created = d.generatedAt
  wb.title = 'Reporte financiero'
  const fecha = d.generatedAt.toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' })
  const who = d.name || d.username || 'ti'
  const sub = `Preparado para ${who} · ${fecha}`

  const expenses = [...d.expenses].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  const months = [...new Set([...d.monthIncomes.map((m) => m.month), ...expenses.map((e) => e.month), d.currentMonth])].sort()

  // Hojas en el orden en que se ven
  const wsRes = wb.addWorksheet('Resumen')
  const wsMes = wb.addWorksheet('Resumen mensual')
  const wsGas = wb.addWorksheet('Gastos')
  const wsIng = wb.addWorksheet('Ingresos')
  const wsDeu = wb.addWorksheet('Deudas')
  const wsPag = wb.addWorksheet('Pagos de deudas')
  const wsFij = wb.addWorksheet('Gastos fijos')
  const wsFon = wb.addWorksheet('Fondo de emergencia')
  const wsPlan = wb.addWorksheet('Plan del asesor')

  // ---------------- Gastos ----------------
  banner(wsGas, 6, 'Gastos', `Todos tus gastos registrados · ${sub}`)
  header(wsGas, 4, ['Fecha', 'Mes', 'Concepto', 'Categoría', 'Tipo', 'Monto'])
  const g0 = 5
  expenses.forEach((e, i) => {
    const r = wsGas.getRow(g0 + i)
    r.values = [toDate(e.date), e.month, e.concept, CATEGORY_LABEL[e.category], e.kind === 'fijo' ? 'Fijo' : 'Variable', money(e.amountCents)]
    r.getCell(1).numFmt = DATE
    r.getCell(6).numFmt = MONEY
    r.getCell(2).alignment = { horizontal: 'center' }
    r.getCell(5).alignment = { horizontal: 'center' }
  })
  const gN = Math.max(g0, g0 + expenses.length - 1)
  zebra(wsGas, g0, gN, 6)
  const gT = gN + 1
  wsGas.getCell(gT, 1).value = 'Total (respeta los filtros)'
  wsGas.mergeCells(gT, 1, gT, 5)
  wsGas.getCell(gT, 6).value = { formula: `SUBTOTAL(109,F${g0}:F${gN})` }
  wsGas.getCell(gT, 6).numFmt = MONEY
  totals(wsGas, gT, 6)
  wsGas.autoFilter = { from: { row: 4, column: 1 }, to: { row: gN, column: 6 } }
  setWidths(wsGas, [13, 10, 34, 18, 11, 14])
  finish(wsGas, 4, C.black)
  const G = (col: string) => `Gastos!$${col}$${g0}:$${col}$${gN}`

  // ---------------- Ingresos ----------------
  banner(wsIng, 6, 'Ingresos', `Sueldo, descuentos e ingresos extra por mes · ${sub}`)
  header(wsIng, 4, ['Mes', 'Nombre', 'Sueldo bruto', 'Descuentos (IESS, etc.)', 'Ingresos extra', 'Ingreso neto'], C.olive)
  const i0 = 5
  months.forEach((m, i) => {
    const inc = d.monthIncomes.find((x) => x.month === m)
    const extras = d.extraIncomes.filter((x) => x.month === m).reduce((a, x) => a + x.amountCents, 0)
    const ded = inc ? inc.deductions.reduce((a, x) => a + x.amountCents, 0) : 0
    const r = wsIng.getRow(i0 + i)
    r.values = [m, cap(monthLabel(m)), money(inc?.grossCents ?? 0), money(ded), money(extras)]
    r.getCell(6).value = { formula: `C${i0 + i}-D${i0 + i}+E${i0 + i}` }
    for (const c of [3, 4, 5, 6]) r.getCell(c).numFmt = MONEY
    r.getCell(6).font = { name: FONT, bold: true, color: { argb: C.olive } }
  })
  const iN = i0 + months.length - 1
  zebra(wsIng, i0, iN, 6)
  const iT = iN + 1
  wsIng.getCell(iT, 1).value = 'Total'
  wsIng.mergeCells(iT, 1, iT, 2)
  for (const [c, col] of [[3, 'C'], [4, 'D'], [5, 'E'], [6, 'F']] as const) {
    wsIng.getCell(iT, c).value = { formula: `SUM(${col}${i0}:${col}${iN})` }
    wsIng.getCell(iT, c).numFmt = MONEY
  }
  totals(wsIng, iT, 6)
  setWidths(wsIng, [10, 18, 15, 22, 16, 16])
  finish(wsIng, 4, C.olive)

  // ---------------- Resumen mensual ----------------
  banner(wsMes, 10, 'Resumen mensual', `Ingresos y gastos de cada mes, calculados con fórmulas · ${sub}`)
  header(wsMes, 4, ['Mes', 'Nombre', 'Ingreso neto', 'Necesidades', 'Gustos', 'Deudas y ahorro', 'Total gastado', 'Disponible', '% gastado', 'Estado'])
  const m0 = 5
  months.forEach((m, i) => {
    const r = m0 + i
    const row = wsMes.getRow(r)
    row.getCell(1).value = m
    row.getCell(2).value = cap(monthLabel(m))
    row.getCell(3).value = { formula: `IFERROR(INDEX(Ingresos!$F$${i0}:$F$${iN},MATCH(A${r},Ingresos!$A$${i0}:$A$${iN},0)),0)` }
    CATEGORIES.forEach((cat, j) => {
      row.getCell(4 + j).value = { formula: `SUMIFS(${G('F')},${G('B')},$A${r},${G('D')},"${CATEGORY_LABEL[cat]}")` }
    })
    row.getCell(7).value = { formula: `SUM(D${r}:F${r})` }
    row.getCell(8).value = { formula: `C${r}-G${r}` }
    row.getCell(9).value = { formula: `IF(C${r}=0,0,G${r}/C${r})` }
    row.getCell(10).value = { formula: `IF(C${r}=0,"Sin ingreso",IF(H${r}<0,"En rojo",IF(I${r}>=0.9,"Al límite","Bien")))` }
    for (const c of [3, 4, 5, 6, 7, 8]) row.getCell(c).numFmt = MONEY
    row.getCell(9).numFmt = PCT
    row.getCell(10).alignment = { horizontal: 'center' }
    row.getCell(8).font = { name: FONT, bold: true }
  })
  const mN = m0 + months.length - 1
  zebra(wsMes, m0, mN, 10)
  const mT = mN + 1
  wsMes.getCell(mT, 1).value = 'Total'
  wsMes.mergeCells(mT, 1, mT, 2)
  for (const col of ['C', 'D', 'E', 'F', 'G', 'H']) {
    const c = wsMes.getCell(`${col}${mT}`)
    c.value = { formula: `SUM(${col}${m0}:${col}${mN})` }
    c.numFmt = MONEY
  }
  wsMes.getCell(`I${mT}`).value = { formula: `IF(C${mT}=0,0,G${mT}/C${mT})` }
  wsMes.getCell(`I${mT}`).numFmt = PCT
  totals(wsMes, mT, 10)
  wsMes.addConditionalFormatting({
    ref: `I${m0}:I${mN}`,
    rules: [{ type: 'dataBar', priority: 1, minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: C.oliveLight } } as ExcelJS.DataBarRuleType],
  })
  wsMes.addConditionalFormatting({
    ref: `J${m0}:J${mN}`,
    rules: [
      { type: 'containsText', operator: 'containsText', text: 'En rojo', priority: 2, style: { fill: fill(C.wineSoft), font: { color: { argb: C.wine }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Al límite', priority: 3, style: { fill: fill(C.warnSoft), font: { color: { argb: C.warn }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Bien', priority: 4, style: { fill: fill(C.oliveSoft), font: { color: { argb: C.olive }, bold: true } } },
    ],
  })
  wsMes.addConditionalFormatting({
    ref: `H${m0}:H${mN}`,
    rules: [{ type: 'cellIs', operator: 'lessThan', formulae: ['0'], priority: 5, style: { font: { color: { argb: C.wine }, bold: true } } }],
  })
  setWidths(wsMes, [10, 18, 14, 14, 13, 16, 15, 14, 12, 13])
  finish(wsMes, 4, C.olive)

  // ---------------- Deudas ----------------
  banner(wsDeu, 10, 'Deudas', `Saldos, intereses y cuánto falta · ${sub}`)
  header(wsDeu, 4, ['Acreedor', 'Saldo original', 'Saldo actual', 'Pagado', '% pagado', 'Cuota mínima', 'Tasa anual', 'Interés del mes', 'Meses (solo mínimo)', 'Estado'], C.wine)
  const d0 = 5
  const debts = [...d.debts].sort((a, b) => b.balanceCents - a.balanceCents)
  debts.forEach((x, i) => {
    const r = d0 + i
    const row = wsDeu.getRow(r)
    row.values = [x.creditor, money(x.originalBalanceCents), money(x.balanceCents)]
    row.getCell(4).value = { formula: `B${r}-C${r}` }
    row.getCell(5).value = { formula: `IF(B${r}=0,0,D${r}/B${r})` }
    row.getCell(6).value = money(x.minPaymentCents)
    row.getCell(7).value = x.annualRatePct / 100
    row.getCell(8).value = { formula: `ROUND(C${r}*G${r}/12,2)` }
    row.getCell(9).value = {
      formula: `IF(C${r}<=0,0,IF(F${r}<=H${r},"No termina",IF(G${r}=0,ROUNDUP(C${r}/F${r},0),ROUNDUP(NPER(G${r}/12,-F${r},C${r}),0))))`,
    }
    row.getCell(10).value = { formula: `IF(C${r}<=0,"Pagada",IF(F${r}<=H${r},"Revisar cuota",IF(G${r}>=0.15,"Cara: priorizar","En curso")))` }
    for (const c of [2, 3, 4, 6, 8]) row.getCell(c).numFmt = MONEY
    row.getCell(5).numFmt = PCT
    row.getCell(7).numFmt = '0.00%'
    row.getCell(9).alignment = { horizontal: 'center' }
    row.getCell(10).alignment = { horizontal: 'center' }
    row.getCell(3).font = { name: FONT, bold: true, color: { argb: C.wine } }
  })
  const dN = Math.max(d0, d0 + debts.length - 1)
  zebra(wsDeu, d0, dN, 10)
  const dT = dN + 1
  wsDeu.getCell(dT, 1).value = debts.length ? 'Total' : 'Sin deudas registradas'
  for (const col of ['B', 'C', 'D', 'F', 'H']) {
    const c = wsDeu.getCell(`${col}${dT}`)
    c.value = { formula: `SUM(${col}${d0}:${col}${dN})` }
    c.numFmt = MONEY
  }
  wsDeu.getCell(`E${dT}`).value = { formula: `IF(B${dT}=0,0,D${dT}/B${dT})` }
  wsDeu.getCell(`E${dT}`).numFmt = PCT
  totals(wsDeu, dT, 10, C.wine)
  if (debts.length) {
    wsDeu.addConditionalFormatting({
      ref: `E${d0}:E${dN}`,
      rules: [{ type: 'dataBar', priority: 1, minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: C.oliveLight } } as ExcelJS.DataBarRuleType],
    })
    wsDeu.addConditionalFormatting({
      ref: `J${d0}:J${dN}`,
      rules: [
        { type: 'containsText', operator: 'containsText', text: 'Revisar', priority: 2, style: { fill: fill(C.wineSoft), font: { color: { argb: C.wine }, bold: true } } },
        { type: 'containsText', operator: 'containsText', text: 'Cara', priority: 3, style: { fill: fill(C.warnSoft), font: { color: { argb: C.warn }, bold: true } } },
        { type: 'containsText', operator: 'containsText', text: 'Pagada', priority: 4, style: { fill: fill(C.oliveSoft), font: { color: { argb: C.olive }, bold: true } } },
      ],
    })
  }
  wsDeu.getCell(dT + 2, 1).value = 'Las columnas Pagado, % pagado, Interés del mes y Meses se calculan con fórmulas (NPER) a partir de saldo, cuota y tasa.'
  wsDeu.getCell(dT + 2, 1).font = { name: FONT, italic: true, size: 9, color: { argb: C.muted } }
  setWidths(wsDeu, [24, 15, 15, 13, 11, 14, 11, 15, 18, 16])
  finish(wsDeu, 4, C.wine)
  const debtName = new Map(d.debts.map((x) => [x.id, x.creditor]))

  // ---------------- Pagos de deudas ----------------
  banner(wsPag, 4, 'Pagos de deudas', `Historial de pagos · ${sub}`)
  header(wsPag, 4, ['Fecha', 'Acreedor', 'Monto pagado', 'Bajó del saldo'], C.wine)
  const p0 = 5
  const pays = [...d.debtPayments].sort((a, b) => a.date.localeCompare(b.date))
  pays.forEach((x, i) => {
    const row = wsPag.getRow(p0 + i)
    row.values = [toDate(x.date), debtName.get(x.debtId) ?? 'Deuda eliminada', money(x.amountCents), money(x.appliedCents)]
    row.getCell(1).numFmt = DATE
    row.getCell(3).numFmt = MONEY
    row.getCell(4).numFmt = MONEY
  })
  const pN = Math.max(p0, p0 + pays.length - 1)
  zebra(wsPag, p0, pN, 4)
  wsPag.getCell(pN + 1, 1).value = pays.length ? 'Total pagado' : 'Sin pagos registrados'
  wsPag.mergeCells(pN + 1, 1, pN + 1, 2)
  for (const col of ['C', 'D']) {
    wsPag.getCell(`${col}${pN + 1}`).value = { formula: `SUBTOTAL(109,${col}${p0}:${col}${pN})` }
    wsPag.getCell(`${col}${pN + 1}`).numFmt = MONEY
  }
  totals(wsPag, pN + 1, 4, C.wine)
  wsPag.autoFilter = { from: { row: 4, column: 1 }, to: { row: pN, column: 4 } }
  setWidths(wsPag, [13, 26, 15, 16])
  finish(wsPag, 4, C.wine)

  // ---------------- Gastos fijos ----------------
  banner(wsFij, 5, 'Gastos fijos', `Lo que pagas todos los meses · ${sub}`)
  header(wsFij, 4, ['Concepto', 'Categoría', 'Monto mensual', 'Día del mes', 'Estado'])
  const f0 = 5
  const rec = [...d.recurring].sort((a, b) => Number(b.active) - Number(a.active) || b.amountCents - a.amountCents)
  rec.forEach((x, i) => {
    const row = wsFij.getRow(f0 + i)
    row.values = [x.concept, CATEGORY_LABEL[x.category], money(x.amountCents), x.day, x.active ? 'Activo' : 'Pausado']
    row.getCell(3).numFmt = MONEY
    row.getCell(4).alignment = { horizontal: 'center' }
    row.getCell(5).alignment = { horizontal: 'center' }
  })
  const fN = Math.max(f0, f0 + rec.length - 1)
  zebra(wsFij, f0, fN, 5)
  wsFij.getCell(fN + 1, 1).value = 'Total activo al mes'
  wsFij.mergeCells(fN + 1, 1, fN + 1, 2)
  wsFij.getCell(fN + 1, 3).value = { formula: `SUMIFS(C${f0}:C${fN},E${f0}:E${fN},"Activo")` }
  wsFij.getCell(fN + 1, 3).numFmt = MONEY
  totals(wsFij, fN + 1, 5)
  wsFij.addConditionalFormatting({
    ref: `E${f0}:E${fN}`,
    rules: [{ type: 'containsText', operator: 'containsText', text: 'Pausado', priority: 1, style: { font: { color: { argb: C.muted }, italic: true } } }],
  })
  setWidths(wsFij, [28, 18, 15, 12, 11])
  finish(wsFij, 4, C.black)

  // ---------------- Fondo de emergencia ----------------
  banner(wsFon, 4, 'Fondo de emergencia', `Tu colchón para imprevistos · ${sub}`)
  const kv = (r: number, label: string, value: ExcelJS.CellValue, fmt?: string) => {
    wsFon.getCell(r, 1).value = label
    wsFon.getCell(r, 1).font = { name: FONT, bold: true, color: { argb: C.ink2 } }
    const c = wsFon.getCell(r, 2)
    c.value = value
    if (fmt) c.numFmt = fmt
    c.font = { name: FONT, bold: true, size: 12 }
    for (const col of [1, 2]) {
      wsFon.getCell(r, col).fill = fill(C.oliveSoft)
      wsFon.getCell(r, col).border = thin()
    }
  }
  kv(4, 'Meta del fondo', money(d.emergency.targetCents), MONEY)
  kv(5, 'Meses de gastos esenciales', d.emergency.months)
  kv(6, 'Ahorrado hoy', money(d.emergency.savedCents), MONEY)
  kv(7, 'Avance', { formula: 'IF(B4=0,0,MIN(1,B6/B4))' }, PCT)
  kv(8, 'Te falta', { formula: 'MAX(0,B4-B6)' }, MONEY)
  wsFon.addConditionalFormatting({
    ref: 'B7',
    rules: [{ type: 'dataBar', priority: 1, minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: C.oliveLight } } as ExcelJS.DataBarRuleType],
  })
  header(wsFon, 10, ['Fecha', 'Movimiento', 'Monto', 'Saldo acumulado'], C.olive)
  const e0 = 11
  const movs = [...d.fundMovements].sort((a, b) => a.date.localeCompare(b.date))
  movs.forEach((x, i) => {
    const r = e0 + i
    const row = wsFon.getRow(r)
    row.values = [toDate(x.date), x.amountCents >= 0 ? 'Aporte' : 'Retiro', money(x.amountCents)]
    row.getCell(4).value = { formula: i === 0 ? `C${r}` : `D${r - 1}+C${r}` }
    row.getCell(1).numFmt = DATE
    row.getCell(3).numFmt = MONEY
    row.getCell(4).numFmt = MONEY
  })
  const eN = Math.max(e0, e0 + movs.length - 1)
  zebra(wsFon, e0, eN, 4)
  if (!movs.length) wsFon.getCell(e0, 1).value = 'Sin movimientos registrados en la app'
  setWidths(wsFon, [28, 18, 14, 18])
  finish(wsFon, 10, C.olive)

  // ---------------- Plan del asesor ----------------
  const dg = d.diagnosis
  banner(wsPlan, 4, 'Plan del asesor', `Diagnóstico y pasos recomendados · ${sub}`)
  wsPlan.mergeCells('A4:B4')
  wsPlan.getCell('A4').value = 'Salud financiera'
  wsPlan.getCell('C4').value = dg.score / 100
  wsPlan.getCell('C4').numFmt = '0%'
  wsPlan.getCell('D4').value = HEALTH_LABEL[dg.level]
  for (const a of ['A4', 'C4', 'D4']) {
    wsPlan.getCell(a).font = { name: FONT, bold: true, size: 14, color: { argb: dg.level === 'riesgo' || dg.level === 'critica' ? C.wine : C.olive } }
    wsPlan.getCell(a).fill = fill(C.oliveSoft)
  }
  wsPlan.getCell('B4').fill = fill(C.oliveSoft)
  header(wsPlan, 6, ['#', 'Prioridad', 'Paso', 'Detalle'])
  dg.steps.forEach((s, i) => {
    const row = wsPlan.getRow(7 + i)
    row.values = [i + 1, s.priority === 'urgente' ? 'Urgente' : s.priority === 'importante' ? 'Importante' : 'Después', s.title, s.detail]
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'top' }
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'top' }
    row.getCell(3).alignment = { vertical: 'top', wrapText: true }
    row.getCell(4).alignment = { vertical: 'top', wrapText: true }
    row.getCell(3).font = { name: FONT, bold: true }
    row.height = Math.max(30, Math.ceil(s.detail.length / 70) * 16)
  })
  const sN = 6 + Math.max(1, dg.steps.length)
  zebra(wsPlan, 7, sN, 4)
  wsPlan.addConditionalFormatting({
    ref: `B7:B${sN}`,
    rules: [
      { type: 'containsText', operator: 'containsText', text: 'Urgente', priority: 1, style: { fill: fill(C.wineSoft), font: { color: { argb: C.wine }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Importante', priority: 2, style: { fill: fill(C.warnSoft), font: { color: { argb: C.warn }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Después', priority: 3, style: { fill: fill(C.oliveSoft), font: { color: { argb: C.olive }, bold: true } } },
    ],
  })
  setWidths(wsPlan, [5, 13, 38, 80])
  finish(wsPlan, 6, C.olive)

  // ---------------- Resumen (portada) ----------------
  banner(wsRes, 6, 'Olivo · Reporte financiero', sub)
  const cur = d.currentMonth
  const curRow = m0 + months.indexOf(cur)
  wsRes.getCell('A4').value = `Este mes: ${cap(monthLabel(cur))}`
  wsRes.getCell('A4').font = { name: FONT, bold: true, size: 13, color: { argb: C.olive } }
  const kpis: [string, string, string][] = [
    ['Ingreso neto', `'Resumen mensual'!C${curRow}`, MONEY],
    ['Total gastado', `'Resumen mensual'!G${curRow}`, MONEY],
    ['Disponible', `'Resumen mensual'!H${curRow}`, MONEY],
    ['% del ingreso gastado', `'Resumen mensual'!I${curRow}`, PCT],
  ]
  kpis.forEach(([label, f, fmt], i) => {
    const col = 1 + (i % 2) * 3
    const r = 5 + Math.floor(i / 2) * 3
    wsRes.mergeCells(r, col, r, col + 1)
    wsRes.mergeCells(r + 1, col, r + 1, col + 1)
    const l = wsRes.getCell(r, col)
    l.value = label
    l.font = { name: FONT, size: 10, bold: true, color: { argb: C.muted } }
    const v = wsRes.getCell(r + 1, col)
    v.value = { formula: f }
    v.numFmt = fmt
    v.font = { name: FONT, size: 20, bold: true, color: { argb: i === 2 ? C.olive : C.black } }
    for (const rr of [r, r + 1]) for (const cc of [col, col + 1]) wsRes.getCell(rr, cc).fill = fill(C.cream)
    wsRes.getRow(r + 1).height = 30
  })
  wsRes.addConditionalFormatting({
    ref: 'A9',
    rules: [{ type: 'cellIs', operator: 'lessThan', formulae: ['0'], priority: 1, style: { font: { color: { argb: C.wine }, bold: true } } }],
  })

  // Presupuesto del mes con la regla
  const b0 = 12
  wsRes.getCell(b0 - 1, 1).value = `Tu regla ${d.rule.necesidad}-${d.rule.gusto}-${d.rule.deuda_ahorro} este mes`
  wsRes.getCell(b0 - 1, 1).font = { name: FONT, bold: true, size: 13, color: { argb: C.olive } }
  header(wsRes, b0, ['Categoría', '% del ingreso', 'Meta', 'Real', 'Diferencia', 'Estado'], C.olive)
  CATEGORIES.forEach((cat, j) => {
    const r = b0 + 1 + j
    const row = wsRes.getRow(r)
    row.getCell(1).value = CATEGORY_LABEL[cat]
    row.getCell(2).value = d.rule[cat] / 100
    row.getCell(2).numFmt = '0%'
    row.getCell(3).value = { formula: `ROUND('Resumen mensual'!C${curRow}*B${r},2)` }
    row.getCell(4).value = { formula: `'Resumen mensual'!${['D', 'E', 'F'][j]}${curRow}` }
    row.getCell(5).value = { formula: `C${r}-D${r}` }
    row.getCell(6).value =
      cat === 'deuda_ahorro'
        ? { formula: `IF(D${r}>=C${r},"Meta cumplida","Falta aportar")` }
        : { formula: `IF(E${r}<0,"Te pasaste",IF(AND(C${r}>0,D${r}/C${r}>=0.8),"Cerca del límite","Bien"))` }
    for (const c of [3, 4, 5]) row.getCell(c).numFmt = MONEY
    row.getCell(2).alignment = { horizontal: 'center' }
    row.getCell(6).alignment = { horizontal: 'center' }
  })
  zebra(wsRes, b0 + 1, b0 + 3, 6)
  wsRes.addConditionalFormatting({
    ref: `F${b0 + 1}:F${b0 + 3}`,
    rules: [
      { type: 'containsText', operator: 'containsText', text: 'Te pasaste', priority: 2, style: { fill: fill(C.wineSoft), font: { color: { argb: C.wine }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Falta', priority: 3, style: { fill: fill(C.warnSoft), font: { color: { argb: C.warn }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Cerca', priority: 4, style: { fill: fill(C.warnSoft), font: { color: { argb: C.warn }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'Bien', priority: 5, style: { fill: fill(C.oliveSoft), font: { color: { argb: C.olive }, bold: true } } },
      { type: 'containsText', operator: 'containsText', text: 'cumplida', priority: 6, style: { fill: fill(C.oliveSoft), font: { color: { argb: C.olive }, bold: true } } },
    ],
  })

  // Panorama general
  const o0 = b0 + 6
  wsRes.getCell(o0 - 1, 1).value = 'Panorama general'
  wsRes.getCell(o0 - 1, 1).font = { name: FONT, bold: true, size: 13, color: { argb: C.olive } }
  header(wsRes, o0, ['Indicador', '', 'Valor', '', 'Detalle', ''])
  const over: [string, ExcelJS.CellValue, string, string][] = [
    ['Total que debes', { formula: `Deudas!C${dT}` }, MONEY, `${debts.filter((x) => x.balanceCents > 0).length} deuda(s) activa(s)`],
    ['Cuotas mínimas al mes', { formula: `Deudas!F${dT}` }, MONEY, 'Lo sano es menos del 36 % de tu ingreso'],
    ['Cuotas / ingreso neto', { formula: `IF(C${o0 + 7}=0,0,C${o0 + 2}/C${o0 + 7})` }, PCT, 'Relación deuda-ingreso'],
    ['Fondo de emergencia', { formula: `'Fondo de emergencia'!B6` }, MONEY, 'Ahorrado hoy'],
    ['Avance del fondo', { formula: `'Fondo de emergencia'!B7` }, PCT, `Meta: ${d.emergency.months} meses de gastos esenciales`],
    ['Gastos fijos al mes', { formula: `'Gastos fijos'!C${fN + 1}` }, MONEY, 'Solo los activos'],
    ['Ingreso neto del mes', { formula: `'Resumen mensual'!C${curRow}` }, MONEY, cap(monthLabel(cur))],
    ['Salud financiera', dg.score / 100, '0%', HEALTH_LABEL[dg.level]],
  ]
  over.forEach(([label, value, fmt, detail], i) => {
    const r = o0 + 1 + i
    wsRes.mergeCells(r, 1, r, 2)
    wsRes.mergeCells(r, 3, r, 4)
    wsRes.mergeCells(r, 5, r, 6)
    wsRes.getCell(r, 1).value = label
    wsRes.getCell(r, 1).font = { name: FONT, bold: true }
    wsRes.getCell(r, 3).value = value
    wsRes.getCell(r, 3).numFmt = fmt
    wsRes.getCell(r, 3).alignment = { horizontal: 'right' }
    wsRes.getCell(r, 5).value = detail
    wsRes.getCell(r, 5).font = { name: FONT, color: { argb: C.muted } }
  })
  zebra(wsRes, o0 + 1, o0 + over.length, 6)
  wsRes.getCell(o0 + over.length + 2, 1).value = 'Todas las cifras de este resumen son fórmulas: si corriges un gasto en la hoja Gastos, se recalcula solo.'
  wsRes.getCell(o0 + over.length + 2, 1).font = { name: FONT, italic: true, size: 9, color: { argb: C.muted } }
  setWidths(wsRes, [20, 12, 16, 16, 16, 18])
  wsRes.views = [{ showGridLines: false }]
  wsRes.properties.tabColor = { argb: C.olive }
  wsRes.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
  wsRes.headerFooter = { oddFooter: '&L&8Olivo · Tu dinero en paz&R&8Página &P de &N' }

  return wb
}
