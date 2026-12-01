import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StackedBarChart, formatAxis, niceScale } from './StackedBarChart'

describe('niceScale', () => {
  it('rounds the maximum up to a readable value with four even steps', () => {
    expect(niceScale(62_140)).toEqual({ max: 100_000, step: 25_000 })
    expect(niceScale(9_800)).toEqual({ max: 10_000, step: 2_500 })
    expect(niceScale(18_000)).toEqual({ max: 20_000, step: 5_000 })
    expect(niceScale(0)).toEqual({ max: 4, step: 1 })
  })
})

describe('formatAxis', () => {
  it('writes compact pt-BR labels', () => {
    expect(formatAxis(0)).toBe('0')
    expect(formatAxis(25_000)).toBe('25 mil')
    expect(formatAxis(1_200_000)).toBe('1,2 mi')
    expect(formatAxis(2_500)).toBe('2,5 mil')
  })
})

describe('StackedBarChart', () => {
  const props = {
    title: 'Gasto mensal',
    summary: 'Realizado e a pagar de julho a agosto.',
    categories: ['Jul', 'Ago'],
    series: [
      { name: 'Realizado', color: 'var(--primary)', values: ['38200.00', '44900.50'] },
      { name: 'A pagar', color: 'var(--primary)', hatched: true, values: ['1000.10', '0.20'] },
    ],
  }

  it('describes the chart for screen readers', () => {
    render(<StackedBarChart {...props} />)
    expect(
      screen.getByRole('img', { name: /Gasto mensal\. Realizado e a pagar/ }),
    ).toBeInTheDocument()
  })

  it('always offers the same data as a table with exact totals', () => {
    render(<StackedBarChart {...props} />)
    const table = screen.getByRole('table', { name: 'Gasto mensal', hidden: true })
    const rows = within(table).getAllByRole('row', { hidden: true })
    expect(within(rows[1] as HTMLElement).getByText('R$ 39.200,10')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('R$ 44.900,70')).toBeInTheDocument()
  })
})
