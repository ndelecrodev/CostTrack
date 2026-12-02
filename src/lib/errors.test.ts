import { describe, expect, it } from 'vitest'
import {
  DUPLICATE_ERROR,
  GENERIC_ERROR,
  IN_USE_ERROR,
  NETWORK_ERROR,
  NOT_FOUND_ERROR,
  RATE_LIMIT_ERROR,
  SESSION_ERROR,
  friendlyError,
} from './errors'

describe('friendlyError', () => {
  it('shows business messages raised by the database', () => {
    expect(friendlyError({ code: 'P0001', message: 'Informe o nome do espaço.' })).toBe(
      'Informe o nome do espaço.',
    )
    expect(friendlyError({ code: '42501', message: 'Só o proprietário cria espaços.' })).toBe(
      'Só o proprietário cria espaços.',
    )
  })

  it('says what happened for the common technical failures', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate key value' })).toBe(DUPLICATE_ERROR)
    expect(friendlyError({ code: '23503', message: 'violates foreign key constraint "x"' })).toBe(
      IN_USE_ERROR,
    )
    expect(friendlyError({ code: 'PGRST116', message: 'JSON object requested' })).toBe(
      NOT_FOUND_ERROR,
    )
    expect(friendlyError({ code: 'PGRST301', message: 'JWT expired' })).toBe(SESSION_ERROR)
    expect(friendlyError({ message: 'JWT expired' })).toBe(SESSION_ERROR)
    expect(friendlyError({ message: 'x', status: 429 })).toBe(RATE_LIMIT_ERROR)
  })

  it('recognises a lost connection however it is reported', () => {
    expect(friendlyError({ code: '', message: 'TypeError: Failed to fetch' })).toBe(NETWORK_ERROR)
    expect(friendlyError({ message: 'NetworkError when attempting to fetch resource.' })).toBe(
      NETWORK_ERROR,
    )
    expect(friendlyError(new TypeError('Failed to fetch'))).toBe(NETWORK_ERROR)
  })

  it('never shows raw technical text', () => {
    expect(friendlyError(new Error('boom'))).toBe(GENERIC_ERROR)
    expect(friendlyError('nope')).toBe(GENERIC_ERROR)
    expect(friendlyError({ code: 'XX000', message: 'relation "secret" does not exist' })).toBe(
      GENERIC_ERROR,
    )
  })

  it('uses overrides by code first', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate' }, { '23505': 'Já existe.' })).toBe(
      'Já existe.',
    )
  })
})
