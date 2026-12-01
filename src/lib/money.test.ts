import { describe, expect, it } from 'vitest'
import { formatBRL, parseBRL, sumMoney } from './money'

describe('money', () => {
  it('sums without float error', () => {
    expect(sumMoney(['0.1', '0.2']).toString()).toBe('0.3')
    expect(sumMoney(['480000.00', '150000.00', null, undefined]).toString()).toBe('630000')
  })

  it('formats as BRL', () => {
    expect(formatBRL('1234.5')).toBe('R$ 1.234,50')
    expect(formatBRL(0)).toBe('R$ 0,00')
    expect(formatBRL(null)).toBe('R$ 0,00')
    expect(formatBRL('2.675')).toBe('R$ 2,68')
  })

  it('parses pt-BR input', () => {
    expect(parseBRL('1.234,56')?.toString()).toBe('1234.56')
    expect(parseBRL('R$ 10')?.toString()).toBe('10')
    expect(parseBRL('1234,5')?.toString()).toBe('1234.5')
  })

  it('rejects invalid input', () => {
    expect(parseBRL('')).toBeNull()
    expect(parseBRL('abc')).toBeNull()
    expect(parseBRL('1,234.56')).toBeNull()
    expect(parseBRL('12,345')).toBeNull()
  })
})
