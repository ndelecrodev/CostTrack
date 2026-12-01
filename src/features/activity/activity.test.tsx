import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'
import { toCsv } from '@/lib/export/csv'
import { activityCsvRows, entityLabel, periodDates } from './labels'
import type { ActivityRow } from './api'

const api = vi.hoisted(() => ({ fetchActivity: vi.fn(), fetchActivityForExport: vi.fn() }))
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), ...api }))
vi.mock('@/features/team/hooks', () => ({
  useMembers: () => ({
    data: [
      { userId: 'u1', name: 'Ana Souza' },
      { userId: 'u2', name: 'Bruno Lima' },
    ],
  }),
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
const saved = vi.hoisted(() => ({ rows: [] as unknown[] }))
vi.mock('./labels', async (orig) => ({
  ...(await orig<typeof import('./labels')>()),
  downloadActivity: (rows: unknown[]) => {
    saved.rows = rows
  },
}))

const row = (over: Partial<ActivityRow> = {}): ActivityRow => ({
  id: 1,
  at: '2026-11-27T18:40:00',
  actor_id: 'u1',
  actor_name: 'Ana Souza',
  action: 'Criou',
  entity: 'expenses',
  entity_id: 'e1',
  summary: 'Servidor em nuvem',
  details: null,
  ...over,
})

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
  api.fetchActivity.mockReset().mockResolvedValue({
    rows: [row(), row({ id: 2, actor_name: 'Bruno Lima', action: 'Aprovou' })],
    total: 2,
  })
  api.fetchActivityForExport.mockReset().mockResolvedValue({ rows: [row()], truncated: false })
  saved.rows = []
  setRole('admin')
})

describe('activity page', () => {
  it('lists entries with the item label and detail', async () => {
    renderAt('/e/aurora/atividade')
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Bruno Lima')).toBeInTheDocument()
    expect(within(table).getAllByText('Lançamento')).toHaveLength(2)
    expect(within(table).getAllByText('Servidor em nuvem')).toHaveLength(2)
    expect(screen.getByText('2 de 2 registros')).toBeInTheDocument()
  })

  it('only admins reach the log', async () => {
    setRole('leitor')
    renderAt('/e/aurora/atividade')
    expect(
      await screen.findByRole('heading', { name: 'Você não tem permissão' }),
    ).toBeInTheDocument()
    expect(api.fetchActivity).not.toHaveBeenCalled()
  })

  it('sends the chosen filters to the query and resets to page 1', async () => {
    const user = userEvent.setup()
    renderAt('/e/aurora/atividade')
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText('Ação'), 'Aprovou')
    await user.selectOptions(screen.getByLabelText('Quem'), 'u2')
    await waitFor(() =>
      expect(api.fetchActivity).toHaveBeenLastCalledWith(
        'aurora',
        expect.objectContaining({ action: 'Aprovou', actor: 'u2', page: 1 }),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    await waitFor(() =>
      expect(api.fetchActivity).toHaveBeenLastCalledWith(
        'aurora',
        expect.objectContaining({ action: '', actor: '' }),
      ),
    )
  })

  it('exports the filtered log', async () => {
    const user = userEvent.setup()
    renderAt('/e/aurora/atividade')
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: /Exportar registro/ }))
    await waitFor(() => expect(saved.rows).toHaveLength(1))
    expect(api.fetchActivityForExport).toHaveBeenCalledWith(
      'aurora',
      expect.objectContaining({ page: 1 }),
    )
  })
})

describe('activity helpers', () => {
  it('maps tables to readable names and keeps unknown ones', () => {
    expect(entityLabel('projects')).toBe('Projeto')
    expect(entityLabel('algo_novo')).toBe('algo_novo')
  })

  it('computes inclusive periods', () => {
    const now = new Date(2026, 10, 30)
    expect(periodDates('7d', now)).toEqual({ from: '2026-11-24', to: '2026-11-30' })
    expect(periodDates('30d', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(periodDates('ano', now)).toEqual({ from: '2026-01-01', to: '2026-11-30' })
    expect(periodDates('todos', now)).toEqual({ from: '', to: '' })
  })

  it('guards spreadsheet formulas in the exported text', () => {
    const csv = toCsv(activityCsvRows([row({ summary: '=HYPERLINK("x")', actor_name: '+Eve' })]))
    expect(csv).toContain("'=HYPERLINK")
    expect(csv).toContain("'+Eve")
    expect(csv.split('\r\n')[0]).toContain('Quando;Quem;Ação;Item;Detalhe')
  })
})
