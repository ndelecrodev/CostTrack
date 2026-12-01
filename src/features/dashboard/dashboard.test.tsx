import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'
import type { Lookups } from '@/features/expenses/api'

const api = vi.hoisted(() => ({
  fetchKpis: vi.fn(),
  fetchByMonth: vi.fn(),
  fetchByCategory: vi.fn(),
  fetchByProject: vi.fn(),
}))
vi.mock('./api', () => api)

const exp = vi.hoisted(() => ({ fetchLookups: vi.fn() }))
vi.mock('@/features/expenses/api', async (orig) => ({
  ...(await orig<typeof import('@/features/expenses/api')>()),
  ...exp,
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

const lookups: Lookups = {
  projects: [{ id: 'p1', name: 'Plataforma Web v2', archived: false }],
  categories: [],
  vendors: [],
  settings: {
    approval_required: true,
    approval_limit: '5000.00',
    default_usd_rate: '5.54',
    alert_pct: 70,
  },
}

function setRole(role: 'admin' | 'gestor' | 'leitor') {
  const a: Account = {
    profile: {
      id: 'u1',
      email: 'ana@exemplo.com',
      full_name: 'Ana Souza',
      is_owner: false,
      active: true,
      blocked: false,
    },
    spaces: [{ id: 'aurora', name: 'Clínica Aurora', description: null, archived: false, role }],
  }
  account.data = a
}

function renderPage(path = '/e/aurora') {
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
  for (const fn of [...Object.values(api), ...Object.values(exp)]) fn.mockReset()
  exp.fetchLookups.mockResolvedValue(lookups)
  api.fetchKpis.mockResolvedValue({
    orcamento: '220000.00',
    realizado: '158400.00',
    a_pagar: '14800.00',
    em_aprovacao: '9800.00',
    em_aprovacao_qtd: 1,
    saldo: '46800.00',
    atrasados_qtd: 2,
    atrasados_valor: '10400.00',
    sem_comprovante_qtd: 3,
  })
  api.fetchByMonth.mockResolvedValue([
    { month: '2026-07-01', realizado: '38200.00', a_pagar: '0' },
    { month: '2026-08-01', realizado: '44900.50', a_pagar: '1000.10' },
  ])
  api.fetchByCategory.mockResolvedValue([
    {
      category_id: 'c1',
      category_name: 'Pessoas',
      orcamento: '1',
      realizado: '75000.00',
      a_pagar: '0',
    },
    {
      category_id: 'c2',
      category_name: 'Marketing',
      orcamento: '1',
      realizado: '25000.00',
      a_pagar: '0',
    },
    { category_id: 'c3', category_name: 'Outros', orcamento: '1', realizado: '0', a_pagar: '0' },
  ])
  api.fetchByProject.mockResolvedValue([
    {
      project_id: 'p1',
      project_name: 'Plataforma Web v2',
      orcamento: '220000.00',
      realizado: '158400.00',
      a_pagar: '14800.00',
      saldo: '46800.00',
      uso_pct: '72.0',
    },
  ])
  setRole('admin')
})

describe('dashboard', () => {
  it('shows the official numbers from the database, with the four indicators', async () => {
    renderPage()
    const kpis = await screen.findByRole('region', { name: 'Indicadores' })
    expect(await within(kpis).findByText('R$ 220.000,00')).toBeInTheDocument()
    expect(within(kpis).getByText('R$ 158.400,00')).toBeInTheDocument()
    expect(within(kpis).getByText('72,0% do orçamento')).toBeInTheDocument()
    expect(within(kpis).getByText('R$ 14.800,00')).toBeInTheDocument()
    expect(within(kpis).getByText(/2 atrasados · R\$ 10\.400,00/)).toBeInTheDocument()
    expect(within(kpis).getByText('R$ 46.800,00')).toBeInTheDocument()
    expect(screen.getByText('Como estes números são calculados')).toBeInTheDocument()
  })

  it('lists what needs attention with links that open the matching filter', async () => {
    renderPage()
    expect(await screen.findByText('2 lançamentos atrasados')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver atrasados' })).toHaveAttribute(
      'href',
      '/e/aurora/lancamentos?status=atrasado',
    )
    expect(screen.getByText('Plataforma Web v2 está em 72,0% do orçamento')).toBeInTheDocument()
    expect(screen.getByText('3 lançamentos sem comprovante')).toBeInTheDocument()
    expect(screen.getByText('1 pedido em aprovação')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir aprovações' })).toBeInTheDocument()
  })

  it('says everything is fine when nothing needs attention', async () => {
    api.fetchKpis.mockResolvedValue({
      orcamento: '100.00',
      realizado: '10.00',
      a_pagar: '0',
      em_aprovacao: '0',
      em_aprovacao_qtd: 0,
      saldo: '90.00',
      atrasados_qtd: 0,
      atrasados_valor: '0',
      sem_comprovante_qtd: 0,
    })
    api.fetchByProject.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('Tudo certo por aqui')).toBeInTheDocument()
  })

  it('offers the monthly chart as a table and shares by category', async () => {
    renderPage()
    expect(
      await screen.findByRole('img', { name: /Gasto mensal\. Realizado e a pagar em 2 meses/ }),
    ).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Gasto mensal', hidden: true })
    expect(within(table).getByText('R$ 45.900,60')).toBeInTheDocument()
    expect(await screen.findByText(/R\$ 75\.000,00/)).toBeInTheDocument()
    expect(screen.getByText(/75,0%/)).toBeInTheDocument()
    expect(screen.getByText(/25,0%/)).toBeInTheDocument()
    expect(screen.queryByText('Outros')).not.toBeInTheDocument()
  })

  it('reloads with the chosen project and period', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'Indicadores' })
    await screen.findByRole('option', { name: 'Plataforma Web v2' })
    await userEvent.selectOptions(screen.getByLabelText('Projeto'), 'p1')
    await waitFor(() =>
      expect(api.fetchKpis).toHaveBeenLastCalledWith(
        'aurora',
        expect.objectContaining({ project: 'p1' }),
      ),
    )
    await userEvent.selectOptions(screen.getByLabelText('Período'), '3m')
    await waitFor(() => {
      const last = api.fetchKpis.mock.calls.at(-1) as [string, { from: string; to: string }]
      expect(last[1].from).toMatch(/^\d{4}-\d{2}-01$/)
    })
  })

  it('hides "Novo lançamento" from a leitor', async () => {
    setRole('leitor')
    renderPage()
    await screen.findByRole('region', { name: 'Indicadores' })
    expect(screen.queryByRole('link', { name: /Novo lançamento/ })).not.toBeInTheDocument()
  })
})
