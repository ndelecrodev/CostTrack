import { describe, expect, it } from 'vitest'
import { escapeCell, formatCsvNumber, guardFormula, toCsv } from './csv'

describe('guardFormula', () => {
  it.each(['=1+1', '+SUM(A1)', '-2', '@cmd', '\tx', '\rx', '=HYPERLINK("http://x")'])(
    'prefixes a quote on %j',
    (value) => {
      expect(guardFormula(value)).toBe(`'${value}`)
    },
  )

  it('leaves normal text alone', () => {
    expect(guardFormula('Vercel Pro')).toBe('Vercel Pro')
    expect(guardFormula('a=b')).toBe('a=b')
    expect(guardFormula('')).toBe('')
  })
})

describe('escapeCell', () => {
  it('wraps cells that contain the separator, quotes or line breaks', () => {
    expect(escapeCell('a;b')).toBe('"a;b"')
    expect(escapeCell('linha 1\nlinha 2')).toBe('"linha 1\nlinha 2"')
    expect(escapeCell('ele disse "oi"')).toBe('"ele disse ""oi"""')
  })

  it('applies the guard before quoting', () => {
    expect(escapeCell('=1;2')).toBe(`"'=1;2"`)
    expect(escapeCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
  })

  it('writes numbers with a decimal comma and keeps negatives numeric', () => {
    expect(escapeCell(1234.5)).toBe('1234,5')
    expect(escapeCell(-10)).toBe('-10')
    expect(formatCsvNumber(0.3)).toBe('0,3')
  })

  it('writes empty cells for null and undefined', () => {
    expect(escapeCell(null)).toBe('')
    expect(escapeCell(undefined)).toBe('')
  })
})

describe('toCsv', () => {
  const csv = toCsv([
    ['Data', 'Descrição', 'Valor (R$)'],
    ['01/12/2026', 'Café ; açúcar', 12.5],
  ])

  it('starts with a BOM so Excel reads UTF-8', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff)
  })

  it('uses ; and CRLF', () => {
    expect(csv.slice(1)).toBe('Data;Descrição;Valor (R$)\r\n01/12/2026;"Café ; açúcar";12,5\r\n')
  })

  it('keeps accents intact', () => {
    expect(csv).toContain('Descrição')
    expect(csv).toContain('açúcar')
  })
})
