import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'

const api = vi.hoisted(() => ({
  fetchCategories: vi.fn(),
  saveCategory: vi.fn(),
  fetchVendors: vi.fn(),
  fetchSettings: vi.fn(),
  saveSettings: vi.fn(),
}))
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), ...api }))
vi.mock('@/features/activity/api', async (orig) => ({
  ...(await orig<typeof import('@/features/activity/api')>()),
  fetchActivity: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
}))
vi.mock('@/features/approvals/hooks', () => ({ usePendingCounts: () => ({}) }))

const account = vi.hoisted(() => ({ data: null as unknown }))
const archive = vi.hoisted(() => ({ mutateAsync: vi.fn() }))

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
  useSetArchived: () => ({ mutateAsync: archive.mutateAsync, isPending: false }),
}))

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
  for (const fn of Object.values(api)) fn.mockReset()
  archive.mutateAsync.mockReset().mockResolvedValue(undefined)
  api.fetchCategories.mockResolvedValue([
    { id: 'c1', name: 'Infraestrutura', active: true, expenses: 12 },
    { id: 'c2', name: 'Antiga', active: false, expenses: 0 },
  ])
  api.fetchVendors.mockResolvedValue({ rows: [], truncated: false })
  api.fetchSettings.mockResolvedValue({
    approval_required: true,
    approval_limit: '5000.00',
    alert_pct: 70,
    default_usd_rate: '5.54',
  })
  api.saveCategory.mockResolvedValue(undefined)
  api.saveSettings.mockResolvedValue(undefined)
  setRole('admin')
})

describe('settings', () => {
  it('redirects the bare route to categories and lists them with usage', async () => {
    renderAt('/e/aurora/configuracoes/categorias')
    const table = await screen.findByRole('table', { name: 'Categorias' })
    expect(within(table).getByText('Infraestrutura')).toBeInTheDocument()
    expect(within(table).getByText('12')).toBeInTheDocument()
    expect(within(table).getByText('Inativa')).toBeInTheDocument()
  })

  it('only admins reach the screen', async () => {
    setRole('gestor')
    renderAt('/e/aurora/configuracoes/categorias')
    expect(
      await screen.findByRole('heading', { name: 'Você não tem permissão' }),
    ).toBeInTheDocument()
    expect(api.fetchCategories).not.toHaveBeenCalled()
  })

  it('creates a category and rejects a duplicate name', async () => {
    const user = userEvent.setup()
    renderAt('/e/aurora/configuracoes/categorias')
    await screen.findByRole('table', { name: 'Categorias' })
    await user.click(screen.getByRole('button', { name: /Nova categoria/ }))
    await user.type(screen.getByLabelText('Nome'), 'infraestrutura')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Já existe uma categoria com esse nome.')).toBeInTheDocument()
    expect(api.saveCategory).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Nome'))
    await user.type(screen.getByLabelText('Nome'), 'Marketing')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(api.saveCategory).toHaveBeenCalledWith('aurora', {
        id: null,
        name: 'Marketing',
        active: true,
      }),
    )
  })

  it('validates and saves preferences with exact money strings', async () => {
    const user = userEvent.setup()
    renderAt('/e/aurora/configuracoes/preferencias')
    const alert = await screen.findByLabelText(/Avisar quando o orçamento/)
    await user.clear(alert)
    await user.type(alert, '150')
    await user.click(screen.getByRole('button', { name: 'Salvar preferências' }))
    expect(await screen.findByText('Use um número inteiro de 1 a 100.')).toBeInTheDocument()
    expect(api.saveSettings).not.toHaveBeenCalled()

    await user.clear(alert)
    await user.type(alert, '80')
    await user.click(screen.getByRole('button', { name: 'Salvar preferências' }))
    await waitFor(() =>
      expect(api.saveSettings).toHaveBeenCalledWith('aurora', {
        approval_required: true,
        approval_limit: '5000.00',
        alert_pct: 80,
        default_usd_rate: '5.5400',
      }),
    )
  })

  it('asks for confirmation before archiving the space', async () => {
    const user = userEvent.setup()
    renderAt('/e/aurora/configuracoes/espaco')
    await user.click(await screen.findByRole('button', { name: 'Arquivar espaço' }))
    expect(archive.mutateAsync).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Arquivar' }))
    await waitFor(() =>
      expect(archive.mutateAsync).toHaveBeenCalledWith({
        id: 'aurora',
        name: 'Clínica Aurora',
        description: null,
        archived: true,
      }),
    )
  })
})
