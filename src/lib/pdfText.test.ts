import { describe, expect, it } from 'vitest'
import { groupLines, type TextPiece } from './pdfText'

const p = (str: string, x: number, y: number, width = str.length * 5, height = 10): TextPiece => ({ str, x, y, width, height })

describe('groupLines', () => {
  it('une por fila (de arriba hacia abajo) y ordena por x', () => {
    const lines = groupLines([
      p('2.500,00', 400, 700),
      p('01/12/2026', 20, 700),
      p('SUELDO EMPRESA', 90, 701),
      p('03/12/2026', 20, 685),
      p('TIENDA', 90, 685),
      p('12,00', 330, 685),
      p('   ', 500, 685),
    ])
    expect(lines).toEqual(['01/12/2026   SUELDO EMPRESA   2.500,00', '03/12/2026   TIENDA   12,00'])
  })
  it('no mete espacios dentro de una palabra partida', () => {
    expect(groupLines([p('SUPER', 10, 100, 25), p('MAXI', 35, 100, 20)])).toEqual(['SUPERMAXI'])
  })
})
