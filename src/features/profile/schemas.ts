import { z } from 'zod'
import { newPasswordSchema } from '@/features/auth/schemas'

export const nameSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(120, 'Use até 120 caracteres.'),
})

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, 'Informe a senha atual.'),
    password: newPasswordSchema.shape.password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'As senhas não são iguais.',
  })
  .refine((v) => v.password !== v.current, {
    path: ['password'],
    message: 'Use uma senha diferente da atual.',
  })

export interface PasswordCheck {
  label: string
  ok: boolean
}

/** Checklist shown while typing; the symbol line is a bonus and not required. */
export function passwordChecks(p: string): PasswordCheck[] {
  return [
    { label: '10 ou mais caracteres', ok: p.length >= 10 },
    { label: 'Letras maiúsculas e minúsculas', ok: /[a-zà-ÿ]/.test(p) && /[A-ZÀ-Ý]/.test(p) },
    { label: 'Pelo menos um número', ok: /\d/.test(p) },
    { label: 'Um símbolo deixa a senha forte (ex.: ! ou #)', ok: /[^A-Za-zÀ-ÿ\d]/.test(p) },
  ]
}

export function passwordStrength(p: string): 'fraca' | 'média' | 'forte' {
  const n = passwordChecks(p).filter((c) => c.ok).length
  return n >= 4 ? 'forte' : n >= 3 ? 'média' : 'fraca'
}
