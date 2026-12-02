import { z } from 'zod'

const schema = z.object({
  // Only the origin matters: a path pasted by mistake (like /rest/v1/) would break every request.
  VITE_SUPABASE_URL: z
    .string()
    .url()
    .transform((u) => new URL(u).origin),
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
