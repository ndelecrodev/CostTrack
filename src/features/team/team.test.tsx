import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'
import { latestByActor, type Member } from './api'
import { formatLastSeen } from './labels'

const api = vi.hoisted(() => ({
  fetchMembers: vi.fn(),
  addMember: vi.fn(),
  setMemberRole: vi.fn(),
  removeMember: vi.fn(),
  latestByActor: (x: unknown) => x,
}))
vi.mock('./api', async (orig) => ({
  ...api,
  latestByActor: (await orig<typeof import('./api')>()).latestByActor,
}))

vi.mock('@/features/approvals/hooks', () => ({ usePendingCounts: () => ({}) }))

const account = vi.hoisted(() => ({ data: null as unknown }))

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signed-in',
    expired: false,
    session: null,
    userId: 'u1',
    signOut: vi.fn(),
    clearExpired: () => undefined,
  }),
}))

vi.mock('@/features/workspaces/hooks', () => ({
  useAccount: () => ({
    data: account.data,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useSpaceStats: () => ({ data: undefined }),
  useCreateWorkspace: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetArchived: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

const members: Member[] = [
  {
    userId: 'u1',
    name: 'Ana Souza',
    email: 'ana@exemplo.com',
    role: 'admin',
    isOwner: true,
    blocked: false,
    addedAt: '2026-01-01T00:00:00Z',
    lastSeen: new Date().toISOString(),
  },
  {
    userId: 'u2',
    name: 'Bruno Lima',
    email: 'bruno@exemplo.com',
    role: 'leitor',
    isOwner: false,
    blocked: false,
    addedAt: '2026-02-01T00:00:00Z',
    lastSeen: null,
  },
]

function setRole(role: 'admin' | 'gestor' | 'leitor') {
  const a: Account = {
    profile: {
      id: 'u1',
      email: 'ana@exemplo.com',
      full_name: 'Ana Souza',
      is_owner: true,
      active: true,
      blocked: false,
    },
    spaces: [{ id: 'aurora', name: 'Clínica Aurora', description: null, archived: false, role }],
  }
  account.data = a
}

function renderAt(path: string) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  for (const fn of Object.values(api))
    if (typeof fn === 'function' && 'mockReset' in fn) fn.mockReset()
  api.fetchMembers.mockResolvedValue(members)
  setRole('admin')
})

describe('team', () => {
  it('lists people with role, last access and status', async () => {
    renderAt('/e/aurora/equipe')
    const table = await screen.findByRole('table', { name: 'Membros da equipe' })
    expect(within(table).getByText('Bruno Lima')).toBeInTheDocument()
    expect(within(table).getByText('Nunca acessou')).toBeInTheDocument()
    expect(within(table).getByText('Convidado')).toBeInTheDocument()
    expect(within(table).getByText('Ativo')).toBeInTheDocument()
    expect(within(table).getByText(/ana@exemplo\.com · proprietário/)).toBeInTheDocument()
  })

  it('only admins reach the screen', async () => {
    setRole('gestor')
    renderAt('/e/aurora/equipe')
    expect(
      await screen.findByRole('heading', { name: 'Você não tem permissão' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Bruno Lima')).not.toBeInTheDocument()
  })

  it("changes someone's role through the database function", async () => {
    api.setMemberRole.mockResolvedValue(undefined)
    renderAt('/e/aurora/equipe')
    const select = (
      await screen.findAllByRole('combobox', { name: /Alterar perfil de Bruno Lima/ })
    )[0]!
    await userEvent.selectOptions(select, 'gestor')
    await waitFor(() => expect(api.setMemberRole).toHaveBeenCalledWith('aurora', 'u2', 'gestor'))
    expect(await screen.findByText(/Bruno Lima agora é gestor/)).toBeInTheDocument()
  })

  it('does not let you change or remove yourself', async () => {
    renderAt('/e/aurora/equipe')
    expect(
      (await screen.findAllByRole('combobox', { name: /Alterar perfil de Ana Souza/ }))[0]!,
    ).toBeDisabled()
    expect(screen.getAllByRole('button', { name: 'Remover Ana Souza do espaço' })[0]).toBeDisabled()
  })

  it('shows the database message when the last admin would be left out', async () => {
    api.setMemberRole.mockRejectedValue({
      code: 'P0001',
      message: 'O espaço precisa de pelo menos um administrador ativo.',
    })
    renderAt('/e/aurora/equipe')
    await userEvent.selectOptions(
      (await screen.findAllByRole('combobox', { name: /Alterar perfil de Bruno Lima/ }))[0]!,
      'admin',
    )
    expect(
      await screen.findByText('O espaço precisa de pelo menos um administrador ativo.'),
    ).toBeInTheDocument()
  })

  it('confirms before removing a person', async () => {
    api.removeMember.mockResolvedValue(undefined)
    renderAt('/e/aurora/equipe')
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'Remover Bruno Lima do espaço' }))[0]!,
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remover' }))
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith('aurora', 'u2'))
  })
})

describe('add person', () => {
  it('shows the step-by-step and validates the e-mail first', async () => {
    renderAt('/e/aurora/equipe/adicionar')
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar pessoa ao espaço' })
    expect(within(dialog).getByText('No Supabase, crie o usuário')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar ao espaço' }))
    expect(await within(dialog).findByText('Informe um e-mail válido.')).toBeInTheDocument()
    expect(api.addMember).not.toHaveBeenCalled()
  })

  it('adds the person with the chosen role', async () => {
    api.addMember.mockResolvedValue(undefined)
    renderAt('/e/aurora/equipe/adicionar')
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar pessoa ao espaço' })
    await userEvent.type(within(dialog).getByLabelText('E-mail da conta'), 'camila@exemplo.com')
    await userEvent.selectOptions(within(dialog).getByLabelText('Perfil'), 'gestor')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar ao espaço' }))
    await waitFor(() =>
      expect(api.addMember).toHaveBeenCalledWith('aurora', 'camila@exemplo.com', 'gestor'),
    )
  })

  it('shows the database message for an unknown account', async () => {
    api.addMember.mockRejectedValue({
      code: 'P0001',
      message: 'Nenhuma conta com esse e-mail. Crie o usuário em Authentication > Users primeiro.',
    })
    renderAt('/e/aurora/equipe/adicionar')
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar pessoa ao espaço' })
    await userEvent.type(within(dialog).getByLabelText('E-mail da conta'), 'x@exemplo.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adicionar ao espaço' }))
    expect(await within(dialog).findByText(/Nenhuma conta com esse e-mail/)).toBeInTheDocument()
  })
})

describe('helpers', () => {
  it('keeps only the newest sign-in per person', () => {
    const m = latestByActor([
      { actor_id: 'a', at: '2026-12-01T10:00:00Z' },
      { actor_id: 'a', at: '2026-11-01T10:00:00Z' },
      { actor_id: 'b', at: '2026-10-01T10:00:00Z' },
      { actor_id: null, at: '2026-12-01T11:00:00Z' },
    ])
    expect(m.get('a')).toBe('2026-12-01T10:00:00Z')
    expect(m.get('b')).toBe('2026-10-01T10:00:00Z')
    expect(m.size).toBe(2)
  })

  it('formats last access in plain Portuguese', () => {
    const now = new Date(2026, 11, 1, 12, 0)
    expect(formatLastSeen(null, now)).toBe('Nunca acessou')
    expect(formatLastSeen(new Date(2026, 11, 1, 0, 12).toISOString(), now)).toBe('Hoje, 00:12')
    expect(formatLastSeen(new Date(2026, 10, 30, 18, 40).toISOString(), now)).toBe('Ontem, 18:40')
    expect(formatLastSeen(new Date(2026, 10, 27, 9, 5).toISOString(), now)).toBe('27/11, 09:05')
    expect(formatLastSeen(new Date(2025, 5, 3, 9, 5).toISOString(), now)).toBe('03/06/2025, 09:05')
  })
})
