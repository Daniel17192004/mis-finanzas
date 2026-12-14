import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { diagnose } from '../lib/advisor'
import { buildWorkbook, type ExportData } from './excel'

const data: ExportData = {
  generatedAt: new Date('2026-12-14T12:00:00Z'),
  name: 'Ana',
  username: 'ana',
  rule: { necesidad: 70, gusto: 20, deuda_ahorro: 10 },
  currentMonth: '2026-12',
  monthIncomes: [
    { month: '2026-11', grossCents: 100000, deductions: [{ label: 'IESS', amountCents: 9450 }] },
    { month: '2026-12', grossCents: 100000, deductions: [{ label: 'IESS', amountCents: 9450 }] },
  ],
  extraIncomes: [{ id: 1, month: '2026-12', date: '2026-12-05', concept: 'Venta', amountCents: 5000 }],
  expenses: [
    { id: 1, month: '2026-12', date: '2026-12-01', concept: 'Arriendo', amountCents: 30000, category: 'necesidad', kind: 'fijo', createdAt: 1 },
    { id: 2, month: '2026-12', date: '2026-12-03', concept: 'Cine', amountCents: 1500, category: 'gusto', kind: 'variable', createdAt: 2 },
    { id: 3, month: '2026-11', date: '2026-11-10', concept: 'Comida', amountCents: 8000, category: 'necesidad', kind: 'variable', createdAt: 3 },
  ],
  recurring: [{ id: 1, concept: 'Arriendo', amountCents: 30000, category: 'necesidad', day: 1, active: true }],
  debts: [{ id: 1, creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 5000, annualRatePct: 16, originalBalanceCents: 80000, createdAt: '2026-10-01' }],
  debtPayments: [{ id: 1, debtId: 1, date: '2026-12-02', amountCents: 5000, appliedCents: 4300 }],
  fundMovements: [
    { id: 1, date: '2026-11-01', amountCents: 10000 },
    { id: 2, date: '2026-12-01', amountCents: -2000 },
  ],
  emergency: { savedCents: 8000, targetCents: 90000, months: 3 },
  diagnosis: diagnose({ netCents: 90550, fixedNeedsCents: 30000, fixedWantsCents: 0, debts: [{ id: 1, creditor: 'Tarjeta', balanceCents: 50000, minPaymentCents: 5000, annualRatePct: 16 }], emergencySavedCents: 8000, dependents: 0, incomeType: 'fijo', goal: 'deudas' }),
}

describe('reporte de Excel', () => {
  it('tiene todas las hojas, datos y fórmulas, y se puede escribir y volver a leer', async () => {
    const wb = buildWorkbook(ExcelJS, data)
    const buf = await wb.xlsx.writeBuffer()
    const back = new ExcelJS.Workbook()
    await back.xlsx.load(buf as ArrayBuffer)
    expect(back.worksheets.map((w) => w.name)).toEqual([
      'Resumen', 'Resumen mensual', 'Gastos', 'Ingresos', 'Deudas', 'Pagos de deudas', 'Gastos fijos', 'Fondo de emergencia', 'Plan del asesor',
    ])
    const gastos = back.getWorksheet('Gastos')!
    expect(gastos.getCell('C5').value).toBe('Comida')
    expect(gastos.getCell('F8').value).toMatchObject({ formula: 'SUBTOTAL(109,F5:F7)' })
    const ing = back.getWorksheet('Ingresos')!
    expect(ing.getCell('F6').value).toMatchObject({ formula: 'C6-D6+E6' })
    expect(ing.getCell('E6').value).toBe(50)
    const mes = back.getWorksheet('Resumen mensual')!
    expect(String((mes.getCell('D6').value as { formula: string }).formula)).toContain('SUMIFS(Gastos!$F$5:$F$7')
    const deu = back.getWorksheet('Deudas')!
    expect(String((deu.getCell('I5').value as { formula: string }).formula)).toContain('NPER')
    const res = back.getWorksheet('Resumen')!
    expect(res.getCell('A6').value).toMatchObject({ formula: "'Resumen mensual'!C6" })
    const fon = back.getWorksheet('Fondo de emergencia')!
    expect(fon.getCell('D12').value).toMatchObject({ formula: 'D11+C12' })
  })

  it('funciona sin datos', async () => {
    const empty: ExportData = { ...data, monthIncomes: [], extraIncomes: [], expenses: [], recurring: [], debts: [], debtPayments: [], fundMovements: [] }
    const buf = await buildWorkbook(ExcelJS, empty).xlsx.writeBuffer()
    expect(buf.byteLength).toBeGreaterThan(5000)
  })
})
