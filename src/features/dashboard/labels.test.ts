import { describe, expect, it } from 'vitest'
import { formatAgo, monthLabel, spansYears } from './labels'

describe('monthLabel', () => {
  const now = new Date(2026, 11, 10)
  it('abbreviates the month and marks the current one as partial', () => {
    expect(monthLabel('2026-07-01', { showYear: false, now })).toBe('Jul')
    expect(monthLabel('2026-12-01', { showYear: false, now })).toBe('Dez (parcial)')
  })

  it('adds the year when the chart crosses years', () => {
    expect(monthLabel('2025-11-01', { showYear: true, now })).toBe('Nov/25')
    expect(spansYears([{ month: '2025-12-01' }, { month: '2026-01-01' }])).toBe(true)
    expect(spansYears([{ month: '2026-01-01' }, { month: '2026-02-01' }])).toBe(false)
  })
})

describe('formatAgo', () => {
  it('describes how fresh the data is', () => {
    const now = 1_000_000_000
    expect(formatAgo(now - 20_000, now)).toBe('agora')
    expect(formatAgo(now - 60_000, now)).toBe('há 1 min')
    expect(formatAgo(now - 3 * 3_600_000, now)).toBe('há 3 h')
  })
})
