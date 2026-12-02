import { describe, expect, it } from 'vitest'
import { count, plural } from './plural'

describe('plural', () => {
  it('uses the singular only for one', () => {
    expect(plural(1, 'ativo', 'ativos')).toBe('ativo')
    expect(plural(0, 'ativo', 'ativos')).toBe('ativos')
    expect(plural(2, 'ativo', 'ativos')).toBe('ativos')
  })

  it('formats the number the Brazilian way', () => {
    expect(count(1, 'lançamento', 'lançamentos')).toBe('1 lançamento')
    expect(count(1234, 'lançamento', 'lançamentos')).toBe('1.234 lançamentos')
  })
})
