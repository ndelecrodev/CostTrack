import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'
import type { Lookups } from '@/features/expenses/api'
import type { ProjectDetail, ProjectListItem } from './api'

const api = vi.hoisted(() => ({
  fetchProjects: vi.fn(),
  fetchProject: vi.fn(),
  fetchProjectCategories: vi.fn(),
  saveProject: vi.fn(),
}))
vi.mock('./api', () => api)

const exp = vi.hoisted(() => ({ listExpenses: vi.fn(), fetchLookups: vi.fn() }))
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
  projects: [],
  categories: [
    { id: 'c1', name: 'Pessoas', active: true },
    { id: 'c2', name: 'Outros', active: true },
  ],
  vendors: [],
  settings: {
    approval_required: true,
    approval_limit: '5000.00',
    default_usd_rate: '5.54',
    alert_pct: 70,
  },
}

const web: ProjectListItem = {
  id: 'p1',
  name: 'Plataforma Web v2',
  description: null,
  startDate: '2026-07-01',
  endDate: '2026-12-31',
  archived: false,
  budget: '220000.00',
  summary: { realizado: '158400.00', aPagar: '14800.00', saldo: '46800.00', usoPct: '72.0' },
  topCategory: 'Pessoas',
}
const mobile: ProjectListItem = {
  ...web,
  id: 'p2',
  name: 'App Mobile',
  budget: '140000.00',
  summary: { realizado: '40000.00', aPagar: '21300.00', saldo: '78700.00', usoPct: '28.6' },
}
const old: ProjectListItem = { ...web, id: 'p3', name: 'Casa 2025', archived: true, summary: null }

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
  for (const fn of [...Object.values(api), ...Object.values(exp)]) fn.mockReset()
  api.fetchProjects.mockResolvedValue([web, mobile, old])
  exp.fetchLookups.mockResolvedValue(lookups)
  exp.listExpenses.mockResolvedValue({ rows: [], total: 0 })
  setRole('admin')
})

describe('projects list', () => {
  it('shows totals, the alert state and the hatched "a pagar" legend', async () => {
    renderAt('/e/aurora/projetos')
    const web = await screen.findByRole('link', { name: 'Plataforma Web v2' })
    const card = web.closest('article') as HTMLElement
    expect(within(card).getByText('R$ 158.400,00')).toBeInTheDocument()
    expect(within(card).getByText('de R$ 220.000,00')).toBeInTheDocument()
    expect(within(card).getByText('Atenção')).toBeInTheDocument()
    expect(within(card).getByText(/Realizado 72,0%/)).toBeInTheDocument()
    expect(within(card).getByText(/A pagar 6,7%/)).toBeInTheDocument()
    expect(within(card).getByText('Pessoas')).toBeInTheDocument()

    const mobileCard = screen
      .getByRole('link', { name: 'App Mobile' })
      .closest('article') as HTMLElement
    expect(within(mobileCard).getByText('Dentro do orçamento')).toBeInTheDocument()
  })

  it('splits active and archived projects in tabs', async () => {
    renderAt('/e/aurora/projetos')
    await screen.findByRole('link', { name: 'Plataforma Web v2' })
    expect(screen.getByRole('tab', { name: 'Ativos · 2' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Arquivados · 1' }))
    expect(screen.getByText('Casa 2025')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Plataforma Web v2' })).not.toBeInTheDocument()
  })

  it('hides "Novo projeto" from a leitor', async () => {
    setRole('leitor')
    renderAt('/e/aurora/projetos')
    await screen.findByRole('link', { name: 'Plataforma Web v2' })
    expect(screen.queryByRole('link', { name: /Novo projeto/ })).not.toBeInTheDocument()
  })
})

describe('project form', () => {
  it('requires the main fields and does not call the database', async () => {
    renderAt('/e/aurora/projetos/novo')
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' })
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Criar projeto' }))
    expect(await within(dialog).findByText('Informe o nome do projeto.')).toBeInTheDocument()
    expect(within(dialog).getByText('Informe um orçamento maior que zero.')).toBeInTheDocument()
    expect(api.saveProject).not.toHaveBeenCalled()
  })

  it('shows the live split, blocks an over-budget split and fills "Outros"', async () => {
    renderAt('/e/aurora/projetos/novo')
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' })
    await userEvent.type(await within(dialog).findByLabelText('Orçamento total *'), '1000')
    await userEvent.type(within(dialog).getByLabelText('Pessoas'), '600')
    expect(within(dialog).getByText(/Faltam R\$ 400,00 para distribuir/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: /Colocar em “Outros”/ }))
    expect(within(dialog).getByLabelText('Outros')).toHaveValue('400,00')
    expect(within(dialog).getByText('Tudo distribuído.')).toBeInTheDocument()

    await userEvent.clear(within(dialog).getByLabelText('Pessoas'))
    await userEvent.type(within(dialog).getByLabelText('Pessoas'), '700')
    expect(within(dialog).getByText(/Passa R\$ 100,00 do orçamento/)).toBeInTheDocument()
  })

  it('saves with exact amounts', async () => {
    api.saveProject.mockResolvedValue('new-id')
    api.fetchProject.mockResolvedValue({
      project: { ...web, id: 'new-id' },
      budgets: {},
    } satisfies ProjectDetail)
    renderAt('/e/aurora/projetos/novo')
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' })
    await userEvent.type(await within(dialog).findByLabelText('Nome do projeto *'), 'Site novo')
    await userEvent.type(within(dialog).getByLabelText('Início *'), '2026-07-01')
    await userEvent.type(within(dialog).getByLabelText('Fim *'), '2026-12-31')
    await userEvent.type(within(dialog).getByLabelText('Orçamento total *'), '220000')
    await userEvent.type(within(dialog).getByLabelText('Pessoas'), '110.000,50')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Criar projeto' }))
    await waitFor(() => expect(api.saveProject).toHaveBeenCalled())
    expect(api.saveProject).toHaveBeenCalledWith('aurora', null, {
      name: 'Site novo',
      description: null,
      start_date: '2026-07-01',
      end_date: '2026-12-31',
      budget_total: '220000.00',
      archived: false,
      budgets: [{ category_id: 'c1', amount: '110000.50' }],
    })
  })
})

describe('project detail', () => {
  it('shows indicators and the category table with alert color and percentages', async () => {
    api.fetchProject.mockResolvedValue({ project: web, budgets: {} } satisfies ProjectDetail)
    api.fetchProjectCategories.mockResolvedValue([
      {
        category_id: 'c1',
        category_name: 'Pessoas',
        orcamento: '110000.00',
        realizado: '99000.00',
        a_pagar: '0',
        uso_pct: '90.0',
      },
      {
        category_id: 'c2',
        category_name: 'Marketing',
        orcamento: '20000.00',
        realizado: '2000.00',
        a_pagar: '0',
        uso_pct: '10.0',
      },
    ])
    renderAt('/e/aurora/projetos/p1')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Plataforma Web v2' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Atenção: 72,0% usado')).toBeInTheDocument()
    const table = await screen.findByRole('table', {
      name: 'Orçamento e realizado por categoria neste projeto',
    })
    expect(within(table).getByText('90,0%')).toBeInTheDocument()
    expect(within(table).getByText('10,0%')).toBeInTheDocument()
    expect(screen.getByText('R$ 46.800,00')).toBeInTheDocument()
  })

  it('shows a friendly 404 for a project that does not exist', async () => {
    api.fetchProject.mockResolvedValue(null)
    renderAt('/e/aurora/projetos/zzz')
    expect(
      await screen.findByRole('heading', { name: 'Página não encontrada' }),
    ).toBeInTheDocument()
  })
})
