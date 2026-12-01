import { z } from 'zod'

const schema = z.object({
  VITE_SUPABASE_URL: z.string().url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(20),
})

export type AppEnv = z.infer<typeof schema>

/** Returns the validated environment, or null when it is missing or malformed. */
export function readEnv(raw: Record<string, unknown> = import.meta.env): AppEnv | null {
  const parsed = schema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

/** Base path used for redirect links (matches Vite's `base`). */
export const BASE_URL = import.meta.env.BASE_URL
