import { describe, expect, it } from 'vitest'
import { fieldErrors, loginSchema, newPasswordSchema } from './schemas'

describe('loginSchema', () => {
  it('accepts valid data and trims the e-mail', () => {
    const r = loginSchema.safeParse({ email: '  voce@empresa.com ', password: 'x' })
    expect(r.success && r.data.email).toBe('voce@empresa.com')
  })

  it('reports per-field messages', () => {
    const r = loginSchema.safeParse({ email: 'abc', password: '' })
    expect(r.success).toBe(false)
    if (!r.success) {
      expect(fieldErrors<'email' | 'password'>(r.error)).toEqual({
        email: 'Informe um e-mail válido.',
        password: 'Informe sua senha.',
      })
    }
  })
})

describe('newPasswordSchema', () => {
  it('requires length, a letter and a number', () => {
    expect(newPasswordSchema.safeParse({ password: 'curta1', confirm: 'curta1' }).success).toBe(
      false,
    )
    expect(
      newPasswordSchema.safeParse({ password: '1234567890', confirm: '1234567890' }).success,
    ).toBe(false)
    expect(
      newPasswordSchema.safeParse({ password: 'abcdefghij', confirm: 'abcdefghij' }).success,
    ).toBe(false)
    expect(
      newPasswordSchema.safeParse({ password: 'senhaforte12', confirm: 'senhaforte12' }).success,
    ).toBe(true)
  })

  it('requires the confirmation to match', () => {
    const r = newPasswordSchema.safeParse({ password: 'senhaforte12', confirm: 'outrasenha12' })
    expect(r.success).toBe(false)
    if (!r.success) expect(fieldErrors(r.error)).toEqual({ confirm: 'As senhas não são iguais.' })
  })
})
