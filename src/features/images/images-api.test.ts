import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({
  uploads: [] as { path: string; opts: Record<string, unknown> }[],
  removed: [] as string[][],
  rpc: [] as { fn: string; args: Record<string, unknown> }[],
  updates: [] as { values: Record<string, unknown>; id: string }[],
  rpcError: null as { message: string } | null,
}))

vi.mock('@/lib/supabase', () => ({
  requireSupabase: () => ({
    storage: {
      from: (bucket: string) => {
        expect(bucket).toBe('avatars')
        return {
          upload: async (path: string, _blob: Blob, opts: Record<string, unknown>) => {
            calls.uploads.push({ path, opts })
            return { error: null }
          },
          remove: async (paths: string[]) => {
            calls.removed.push(paths)
            return { error: null }
          },
        }
      },
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.rpc.push({ fn, args })
      return { error: calls.rpcError }
    },
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: async (_col: string, id: string) => {
          calls.updates.push({ values, id })
          return { error: calls.rpcError }
        },
      }),
    }),
  }),
}))

import { clearAvatar, clearWorkspaceLogo, setAvatar, setWorkspaceLogo } from './api'

const WS = '3b1f6c2e-9a41-4d0e-8c11-0a5e6f7d8b90'
const USER = '9d0e7a11-2b3c-4d5e-8f60-1a2b3c4d5e6f'
const image = { blob: new Blob(['x'], { type: 'image/webp' }), ext: 'webp' as const }

beforeEach(() => {
  calls.uploads.length = 0
  calls.removed.length = 0
  calls.rpc.length = 0
  calls.updates.length = 0
  calls.rpcError = null
})

describe('workspace logo', () => {
  it('uploads into the workspace folder, never overwriting, then swaps and cleans up', async () => {
    const old = `workspaces/${WS}/logo-old.webp`
    await setWorkspaceLogo(WS, image, old)
    const up = calls.uploads[0]
    expect(up?.path).toMatch(new RegExp(`^workspaces/${WS}/logo-[a-z0-9]+\\.webp$`))
    expect(up?.opts).toMatchObject({ upsert: false, contentType: 'image/webp' })
    expect(calls.rpc[0]).toEqual({
      fn: 'set_workspace_logo',
      args: { p_id: WS, p_path: up?.path },
    })
    expect(calls.removed).toEqual([[old]])
  })

  it('deletes the new file again when the database refuses it', async () => {
    calls.rpcError = { message: 'Sem permissão.' }
    await expect(setWorkspaceLogo(WS, image, null)).rejects.toBeTruthy()
    expect(calls.removed).toEqual([[calls.uploads[0]?.path]])
  })

  it('does not try to delete a previous value that is not one of our paths', async () => {
    await setWorkspaceLogo(WS, image, '../../receipts/x.pdf')
    expect(calls.removed).toEqual([])
  })

  it('removes the logo and its file', async () => {
    const old = `workspaces/${WS}/logo-old.webp`
    await clearWorkspaceLogo(WS, old)
    expect(calls.rpc[0]).toEqual({ fn: 'set_workspace_logo', args: { p_id: WS, p_path: null } })
    expect(calls.removed).toEqual([[old]])
  })
})

describe('user photo', () => {
  it('uploads into the person folder and points the profile at it', async () => {
    await setAvatar(USER, image, null)
    const path = calls.uploads[0]?.path ?? ''
    expect(path).toMatch(new RegExp(`^users/${USER}/avatar-[a-z0-9]+\\.webp$`))
    expect(calls.updates).toEqual([{ values: { avatar_path: path }, id: USER }])
  })

  it('cleans up the upload when the profile update fails', async () => {
    calls.rpcError = { message: 'x' }
    await expect(setAvatar(USER, image, null)).rejects.toBeTruthy()
    expect(calls.removed).toEqual([[calls.uploads[0]?.path]])
  })

  it('clears the photo', async () => {
    await clearAvatar(USER, `users/${USER}/avatar-old.png`)
    expect(calls.updates).toEqual([{ values: { avatar_path: null }, id: USER }])
    expect(calls.removed).toHaveLength(1)
  })
})
