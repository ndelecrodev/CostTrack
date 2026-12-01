import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PARAMS,
  hasActiveFilters,
  parseParams,
  sanitizeSearch,
  toSearchParams,
} from './filters'

const uuid = '3b1f2a4c-1111-4222-8333-444455556666'

describe('list params', () => {
  it('defaults when the URL is empty', () => {
    expect(parseParams(new URLSearchParams())).toEqual(DEFAULT_PARAMS)
  })

  it('round-trips non-default values', () => {
    const p = {
      ...DEFAULT_PARAMS,
      q: 'vercel',
      project: uuid,
      status: 'atrasado' as const,
      period: '3m' as const,
      sort: 'valor' as const,
      dir: 'asc' as const,
      page: 3,
      size: 25,
    }
    expect(parseParams(toSearchParams(p))).toEqual(p)
  })

  it('omits defaults from the URL', () => {
    expect(toSearchParams(DEFAULT_PARAMS).toString()).toBe('')
  })

  it('ignores invalid values instead of passing them to the database', () => {
    const p = parseParams(
      new URLSearchParams('projeto=1;drop&status=hack&ordem=senha&pagina=-4&por=9999&periodo=x'),
    )
    expect(p).toEqual(DEFAULT_PARAMS)
  })

  it('detects active filters', () => {
    expect(hasActiveFilters(DEFAULT_PARAMS)).toBe(false)
    expect(hasActiveFilters({ ...DEFAULT_PARAMS, q: 'a' })).toBe(true)
    expect(hasActiveFilters({ ...DEFAULT_PARAMS, page: 2 })).toBe(false)
  })
})

describe('sanitizeSearch', () => {
  it('removes characters that alter the filter syntax', () => {
    expect(sanitizeSearch('a,b)or(c%_*"x')).toBe('a b or c x')
    expect(sanitizeSearch('  Vercel   Pro ')).toBe('Vercel Pro')
  })
})
