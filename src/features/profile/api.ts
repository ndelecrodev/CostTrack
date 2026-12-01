import { requireSupabase } from '@/lib/supabase'

/** Only the person's own name can change (the database grants just that column). */
export async function updateOwnName(userId: string, fullName: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({ full_name: fullName })
    .eq('id', userId)
  if (error) throw error
}

/** Re-authenticates with the current password before it can be changed. */
export async function verifyPassword(email: string, password: string): Promise<boolean> {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password })
  return !error
}
