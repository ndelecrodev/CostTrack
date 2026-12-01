import { z } from 'zod'

export const emailSchema = z
  .string()
  .trim()
  .regex(/^\S+@\S+\.\S+$/, 'Informe um e-mail válido.')

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe sua senha.'),
})

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(10, 'Use pelo menos 10 caracteres.')
      .regex(/[A-Za-zÀ-ÿ]/, 'Inclua pelo menos uma letra.')
      .regex(/\d/, 'Inclua pelo menos um número.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'As senhas não são iguais.',
  })

export type FieldErrors<T extends string> = Partial<Record<T, string>>

/** Flattens the first message per field from a zod error. */
export function fieldErrors<T extends string>(error: z.ZodError): FieldErrors<T> {
  const out: Partial<Record<string, string>> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '')
    if (key && !out[key]) out[key] = issue.message
  }
  return out as FieldErrors<T>
}
