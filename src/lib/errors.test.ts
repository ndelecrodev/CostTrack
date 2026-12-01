import { describe, expect, it } from 'vitest'
import { GENERIC_ERROR, friendlyError } from './errors'

describe('friendlyError', () => {
  it('shows business messages raised by the database', () => {
    expect(friendlyError({ code: 'P0001', message: 'Informe o nome do espaço.' })).toBe(
      'Informe o nome do espaço.',
    )
    expect(friendlyError({ code: '42501', message: 'Só o proprietário cria espaços.' })).toBe(
      'Só o proprietário cria espaços.',
    )
  })

  it('hides technical errors', () => {
    expect(friendlyError({ code: '23503', message: 'violates foreign key constraint "x"' })).toBe(
      GENERIC_ERROR,
    )
    expect(friendlyError(new Error('boom'))).toBe(GENERIC_ERROR)
    expect(friendlyError('nope')).toBe(GENERIC_ERROR)
  })

  it('uses overrides by code', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate' }, { '23505': 'Já existe.' })).toBe(
      'Já existe.',
    )
  })
})
