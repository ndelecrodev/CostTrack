import { describe, expect, it } from 'vitest'
import { formatDate, formatPeriod, isISODate, periodRange, todayISO } from './dates'

describe('dates', () => {
  it('formats ISO dates without time zone shifts', () => {
    expect(formatDate('2026-12-01')).toBe('01/12/2026')
    expect(formatDate(null)).toBe('')
    expect(formatDate('lixo')).toBe('')
  })

  it('validates calendar dates', () => {
    expect(isISODate('2026-02-28')).toBe(true)
    expect(isISODate('2026-02-30')).toBe(false)
    expect(isISODate('2026-2-3')).toBe(false)
  })

  it('builds today in local time', () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('formats project periods', () => {
    expect(formatPeriod('2026-07-01', '2026-12-31')).toBe('jul – dez 2026')
    expect(formatPeriod('2026-11-01', '2027-02-28')).toBe('nov 2026 – fev 2027')
    expect(formatPeriod('2026-07-01', null)).toBe('a partir de jul 2026')
    expect(formatPeriod(null, null)).toBe('')
  })

  it('computes period presets', () => {
    const now = new Date(2026, 11, 15)
    expect(periodRange('mes', now)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodRange('3m', now)).toEqual({ from: '2026-10-01', to: '2026-12-15' })
    expect(periodRange('ano', now)).toEqual({ from: '2026-01-01', to: '2026-12-31' })
    expect(periodRange('todos', now)).toEqual({ from: null, to: null })
  })

  it('handles the year boundary for the last 3 months', () => {
    expect(periodRange('3m', new Date(2026, 0, 10)).from).toBe('2025-11-01')
  })
})
