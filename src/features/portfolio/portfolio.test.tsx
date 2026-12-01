import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'

const api = vi.hoisted(() => ({
  fetchOverview: vi.fn(),
  fetchSpaceMonths: vi.fn(),
  fetchAlertThresholds: vi.fn(),
}))
vi.mock('./api', () => api)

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

const overview = [
  {
    workspace_id: 'aurora',
    workspace_name: 'Clínica Aurora',
    my_role: 'admin',
    orcamento: '480000.00',
    realizado: '300000.10',
    a_pagar: '40000.00',
    saldo: '139999.90',
    uso_pct: '62.5',
    em_aprovacao_qtd: 2,
    atrasados_qtd: 3,
    projetos_qtd: 4,
  },
  {
    workspace_id: 'pixel',
    workspace_name: 'Estúdio Pixel',
    my_role: 'gestor',
    orcamento: '150000.00',
    realizado: '120000.20',
    a_pagar: '10000.00',
    saldo: '19999.80',
    uso_pct: '80.0',
    em_aprovacao_qtd: 0,
    atrasados_qtd: 0,
    projetos_qtd: 3,
  },
]

function setAccount() {
  const a: Account = {
    profile: {
      id: 'u1',
      email: 'ana@exemplo.com',
      full_name: 'Ana Souza',
      is_owner: false,
      active: true,
      blocked: false,
    },
    spaces: [
      { id: 'aurora', name: 'Clínica Aurora', description: null, archived: false, role: 'admin' },
      { id: 'pixel', name: 'Estúdio Pixel', description: null, archived: false, role: 'gestor' },
    ],
  }
  account.data = a
}

function renderPage() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ToastProvider>
        <MemoryRouter initialEntries={['/portfolio']}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchOverview.mockResolvedValue(overview)
  api.fetchSpaceMonths.mockImplementation((ws: string) =>
    Promise.resolve([
      { month: '2026-07-01', realizado: ws === 'aurora' ? '1000.10' : '500.20', a_pagar: '0' },
      { month: '2026-08-01', realizado: '2000.00', a_pagar: '0' },
    ]),
  )
  api.fetchAlertThresholds.mockResolvedValue({ aurora: 70, pixel: 70 })
  setAccount()
})

describe('portfolio', () => {
  it('consolidates the workspaces with exact sums', async () => {
    renderPage()
    const kpis = await screen.findByRole('region', { name: 'Indicadores consolidados' })
    expect(await within(kpis).findByText('R$ 630.000,00')).toBeInTheDocument()
    expect(within(kpis).getByText('R$ 420.000,30')).toBeInTheDocument()
    expect(within(kpis).getByText('R$ 50.000,00')).toBeInTheDocument()
    expect(within(kpis).getByText('R$ 159.999,70')).toBeInTheDocument()
    expect(within(kpis).getByText('66,7% do orçamento')).toBeInTheDocument()
    expect(screen.getByText(/dos 2 espaços de que você participa/)).toBeInTheDocument()
  })

  it('flags workspaces over their alert threshold, late items and pending approvals', async () => {
    renderPage()
    expect(await screen.findByText('3 lançamentos atrasados em 1 espaço')).toBeInTheDocument()
    expect(screen.getByText('1 espaço no limite do orçamento')).toBeInTheDocument()
    expect(screen.getByText(/Estúdio Pixel \(80,0%\)/)).toBeInTheDocument()
    expect(screen.getByText('2 pedidos em aprovação')).toBeInTheDocument()
  })

  it('lists only the workspaces the database returned, with role and links', async () => {
    renderPage()
    const table = await screen.findByRole('table', {
      name: 'Espaços de que você participa, com orçamento e uso',
    })
    expect(within(table).getByRole('link', { name: 'Clínica Aurora' })).toHaveAttribute(
      'href',
      '/e/aurora',
    )
    expect(within(table).getByText('Administrador · 4 projetos')).toBeInTheDocument()
    expect(within(table).getByText('3 atrasados')).toBeInTheDocument()
  })

  it('stacks the chart by workspace and gives the table alternative', async () => {
    renderPage()
    expect(await screen.findByRole('img', { name: /somando 2 espaços/ })).toBeInTheDocument()
    const table = screen.getByRole('table', {
      name: 'Gasto realizado por mês e por espaço',
      hidden: true,
    })
    expect(within(table).getByText('Clínica Aurora')).toBeInTheDocument()
    expect(within(table).getByText('R$ 1.500,30')).toBeInTheDocument()
  })

  it('asks one month series per workspace and reloads on period change', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'Indicadores consolidados' })
    await waitFor(() => expect(api.fetchSpaceMonths).toHaveBeenCalledTimes(2))
    expect(api.fetchSpaceMonths.mock.calls.map((c) => c[0]).sort()).toEqual(['aurora', 'pixel'])
    await userEvent.selectOptions(screen.getByLabelText('Período'), 'mes')
    await waitFor(() => {
      const last = api.fetchOverview.mock.calls.at(-1) as [{ from: string; to: string }]
      expect(last[0].from).toMatch(/^\d{4}-\d{2}-01$/)
    })
  })

  it('shows an empty message when there is no active workspace', async () => {
    api.fetchOverview.mockResolvedValue([])
    renderPage()
    expect(
      await screen.findByText('Você não participa de nenhum espaço ativo.'),
    ).toBeInTheDocument()
  })
})
