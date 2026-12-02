import { z } from 'zod'
import { requireSupabase } from '@/lib/supabase'
import { sumMoney } from '@/lib/money'
import type Decimal from 'decimal.js'

const roleSchema = z.enum(['admin', 'gestor', 'leitor'])

const profileSchema = z.object({
  id: z.string(),
  email: z.string(),
  full_name: z.string(),
  is_owner: z.boolean(),
  active: z.boolean(),
  blocked: z.boolean(),
  avatar_path: z.string().nullish(),
})

const workspaceRow = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  archived: z.boolean(),
  logo_path: z.string().nullish(),
})

const memberRowSchema = z.object({
  workspace_id: z.string(),
  role: roleSchema,
  // PostgREST embeds a to-one relation as an object; tolerate a one-element array too.
  workspaces: z.preprocess((v) => (Array.isArray(v) ? v[0] : v), workspaceRow),
})

export type Profile = z.infer<typeof profileSchema>

export interface Space {
  id: string
  name: string
  description: string | null
  archived: boolean
  logo_path?: string | null
  role: z.infer<typeof roleSchema>
}

export interface Account {
  profile: Profile
  spaces: Space[]
}

/** The signed-in person's profile and the workspaces they belong to (with their role in each). */
export async function fetchAccount(userId: string): Promise<Account> {
  const sb = requireSupabase()
  const [profileRes, membersRes] = await Promise.all([
    sb
      .from('profiles')
      .select('id,email,full_name,is_owner,active,blocked,avatar_path')
      .eq('id', userId)
      .single(),
    sb
      .from('workspace_members')
      .select('workspace_id,role,workspaces(id,name,description,archived,logo_path)')
      .eq('user_id', userId),
  ])
  if (profileRes.error) throw profileRes.error
  if (membersRes.error) throw membersRes.error

  const profile = profileSchema.parse(profileRes.data)
  const spaces = z
    .array(memberRowSchema)
    .parse(membersRes.data)
    .map<Space>((m) => ({ ...m.workspaces, role: m.role }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return { profile, spaces }
}

export interface SpaceStats {
  projects: number
  people: number
  budget: Decimal
}

const projectRowSchema = z.object({
  workspace_id: z.string(),
  budget_total: z.union([z.string(), z.number()]),
  archived: z.boolean(),
})
const memberCountRowSchema = z.object({ workspace_id: z.string() })

/** Pure aggregation (exact money math) so it can be tested without a database. */
export function buildStats(
  ids: string[],
  projects: z.infer<typeof projectRowSchema>[],
  members: z.infer<typeof memberCountRowSchema>[],
): Record<string, SpaceStats> {
  const out: Record<string, SpaceStats> = {}
  for (const id of ids) {
    const active = projects.filter((p) => p.workspace_id === id && !p.archived)
    out[id] = {
      projects: active.length,
      people: members.filter((m) => m.workspace_id === id).length,
      budget: sumMoney(active.map((p) => p.budget_total)),
    }
  }
  return out
}

export async function fetchSpaceStats(ids: string[]): Promise<Record<string, SpaceStats>> {
  if (ids.length === 0) return {}
  const sb = requireSupabase()
  const [projectsRes, membersRes] = await Promise.all([
    sb.from('projects').select('workspace_id,budget_total,archived').in('workspace_id', ids),
    sb.from('workspace_members').select('workspace_id').in('workspace_id', ids),
  ])
  if (projectsRes.error) throw projectsRes.error
  if (membersRes.error) throw membersRes.error
  return buildStats(
    ids,
    z.array(projectRowSchema).parse(projectsRes.data),
    z.array(memberCountRowSchema).parse(membersRes.data),
  )
}

export async function createWorkspace(name: string, description: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('create_workspace', {
    p_name: name,
    p_description: description === '' ? null : description,
  })
  if (error) throw error
  return z.string().parse(data)
}

export async function updateWorkspace(input: {
  id: string
  name: string
  description: string | null
  archived: boolean
}): Promise<void> {
  const { error } = await requireSupabase().rpc('update_workspace', {
    p_id: input.id,
    p_name: input.name,
    p_description: input.description,
    p_archived: input.archived,
  })
  if (error) throw error
}
