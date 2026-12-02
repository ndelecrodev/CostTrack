import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'

const roleSchema = z.enum(['admin', 'gestor', 'leitor'])
export type MemberRole = z.infer<typeof roleSchema>

const memberRowSchema = z.object({
  user_id: z.string(),
  role: roleSchema,
  created_at: z.string(),
  // PostgREST embeds a to-one relation as an object; tolerate a one-element array too.
  profiles: z.preprocess(
    (v) => (Array.isArray(v) ? v[0] : v),
    z
      .object({
        full_name: z.string(),
        email: z.string(),
        is_owner: z.boolean(),
        blocked: z.boolean(),
        avatar_path: z.string().nullish(),
      })
      .nullable(),
  ),
})

const signInSchema = z.object({ actor_id: z.string().nullable(), at: z.string() })

export interface Member {
  userId: string
  name: string
  email: string
  role: MemberRole
  isOwner: boolean
  blocked: boolean
  avatarPath?: string | null
  addedAt: string
  /** ISO time of the last sign-in recorded in the activity log, or null when never. */
  lastSeen: string | null
}

/** Latest sign-in per person, from a newest-first list. */
export function latestByActor(
  rows: { actor_id: string | null; at: string }[],
): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of rows) if (r.actor_id && !out.has(r.actor_id)) out.set(r.actor_id, r.at)
  return out
}

/**
 * workspace_members points at profiles twice (user_id and added_by), so the embed must name the
 * column: without `!user_id` PostgREST answers PGRST201 (ambiguous relationship) and the list fails.
 */
export async function fetchMembers(ws: string): Promise<Member[]> {
  const sb = requireSupabase()
  const [members, logins] = await Promise.all([
    sb
      .from('workspace_members')
      .select(
        'user_id,role,created_at,profiles!user_id(full_name,email,is_owner,blocked,avatar_path)',
      )
      .eq('workspace_id', ws),
    sb
      .from('audit_log')
      .select('actor_id,at')
      .eq('workspace_id', ws)
      .eq('action', 'Entrou')
      .order('at', { ascending: false })
      .limit(1000),
  ])
  if (members.error) throw members.error
  if (logins.error) throw logins.error

  const last = latestByActor(z.array(signInSchema).parse(logins.data))
  return z
    .array(memberRowSchema)
    .parse(members.data)
    .map<Member>((m) => ({
      userId: m.user_id,
      name: m.profiles?.full_name?.trim() || m.profiles?.email || 'Conta sem nome',
      email: m.profiles?.email ?? '',
      role: m.role,
      isOwner: m.profiles?.is_owner ?? false,
      blocked: m.profiles?.blocked ?? false,
      avatarPath: m.profiles?.avatar_path ?? null,
      addedAt: m.created_at,
      lastSeen: last.get(m.user_id) ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export async function addMember(ws: string, email: string, role: MemberRole): Promise<void> {
  const { error } = await requireSupabase().rpc('add_workspace_member', {
    p_ws: ws,
    p_email: email,
    p_role: role,
  })
  if (error) throw error
}

export async function setMemberRole(ws: string, userId: string, role: MemberRole): Promise<void> {
  const { error } = await requireSupabase().rpc('set_member_role', {
    p_ws: ws,
    p_user: userId,
    p_role: role,
  })
  if (error) throw error
}

export async function removeMember(ws: string, userId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('remove_member', { p_ws: ws, p_user: userId })
  if (error) throw error
}
