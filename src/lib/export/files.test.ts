import { describe, expect, it } from 'vitest'
import { csvFileName, portfolioFileName, slug, xlsxFileName } from './files'

const now = new Date(2026, 11, 1, 9, 5)

describe('export file names', () => {
  it('slugifies workspace names', () => {
    expect(slug('Clínica Aurora')).toBe('clinica-aurora')
    expect(slug('  Casa & Co (2025) ')).toBe('casa-co-2025')
    expect(slug('日本語')).toBe('espaco')
    expect(slug('../../etc/passwd')).toBe('etc-passwd')
  })

  it('follows the naming rules of the spec', () => {
    expect(csvFileName('Clínica Aurora', now)).toBe(
      'lancamentos_clinica-aurora_2026-12-01_0905.csv',
    )
    expect(xlsxFileName('Clínica Aurora', now)).toBe(
      'relatorio-custos_clinica-aurora_2026-12-01.xlsx',
    )
    expect(portfolioFileName(now)).toBe('portfolio_2026-12-01.xlsx')
  })
})
