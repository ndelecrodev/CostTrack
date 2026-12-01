import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import { DEFAULT_PARAMS } from '@/features/expenses/filters'
import type { Account } from '@/features/workspaces/api'
import type { ExpenseRow, Lookups } from '@/features/expenses/api'
import { ExportDialog } from './ExportDialog'

const collect = vi.hoisted(() => ({
  fetchAllExpenses: vi.fn(),
  fetchPayables: vi.fn(),
  fetchSelected: vi.fn(),
  downloadCsv: vi.fn(),
  downloadExcel: vi.fn(),
}))

vi.mock('./collect', async (orig) => ({
  ...(await orig<typeof import('./collect')>()),
  ...collect,
}))

const exp = vi.hoisted(() => ({ fetchLookups: vi.fn(), listExpenses: vi.fn() }))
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

const row = { id: 'e1', description: 'Vercel' } as ExpenseRow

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

function wrap(ui: React.ReactNode, path = '/') {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  for (const fn of [...Object.values(collect), ...Object.values(exp)]) fn.mockReset()
  exp.fetchLookups.mockResolvedValue(lookups)
  exp.listExpenses.mockResolvedValue({ rows: [], total: 7 })
  collect.fetchAllExpenses.mockResolvedValue([row])
  collect.fetchPayables.mockResolvedValue([row])
  collect.fetchSelected.mockResolvedValue([row])
  collect.downloadCsv.mockReturnValue({ fileName: 'a.csv', rows: 1 })
  collect.downloadExcel.mockResolvedValue({ fileName: 'a.xlsx', rows: 1 })
  setRole('admin')
})

const baseProps = {
  ctx: { ws: 'aurora', workspaceName: 'Clínica Aurora', userName: 'Ana', alertPct: 70 },
  params: DEFAULT_PARAMS,
  scope: { from: null, to: null, project: '', projectLabel: 'Todos os projetos' },
  scopeText: 'Todos os projetos · Todo o período',
  filteredCount: 142,
  selectedIds: [] as string[],
  selectedSum: null as string | null,
  onClose: () => undefined,
}

describe('ExportDialog', () => {
  it('shows the filter scope and disables "selected" when nothing is marked', () => {
    wrap(<ExportDialog {...baseProps} />)
    expect(screen.getByText('Todos do filtro atual · 142 lançamentos')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Só os selecionados/ })).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Excel \(\.xlsx\)/ })).toBeChecked()
  })

  it('starts on the selection when opened from "Exportar seleção"', () => {
    wrap(
      <ExportDialog
        {...baseProps}
        selectedIds={['e1', 'e2']}
        selectedSum="21300.00"
        defaultScope="selected"
      />,
    )
    expect(screen.getByRole('radio', { name: /Só os 2 selecionados/ })).toBeChecked()
    expect(screen.getByText('Soma R$ 21.300,00')).toBeInTheDocument()
  })

  it('downloads an Excel with the chosen sheets and no receipt links by default', async () => {
    wrap(<ExportDialog {...baseProps} />)
    await userEvent.click(screen.getByRole('button', { name: 'Baixar Excel' }))
    await waitFor(() => expect(collect.downloadExcel).toHaveBeenCalled())
    expect(collect.fetchAllExpenses).toHaveBeenCalledWith(
      'aurora',
      DEFAULT_PARAMS,
      expect.any(Function),
    )
    expect(collect.downloadExcel.mock.calls[0]?.[3]).toMatchObject({
      includeSummary: true,
      includeBreakdowns: true,
      includeReceiptLinks: false,
    })
    expect(await screen.findByText(/a\.xlsx baixado \(1 lançamento\)/)).toBeInTheDocument()
  })

  it('exports only the selected rows as CSV and hides the Excel options', async () => {
    wrap(<ExportDialog {...baseProps} selectedIds={['e1']} defaultScope="selected" />)
    await userEvent.click(screen.getByRole('radio', { name: /CSV \(\.csv\)/ }))
    expect(screen.queryByText('Incluir no Excel', { exact: false })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Baixar CSV' }))
    await waitFor(() => expect(collect.downloadCsv).toHaveBeenCalled())
    expect(collect.fetchSelected).toHaveBeenCalledWith('aurora', ['e1'])
    expect(collect.fetchAllExpenses).not.toHaveBeenCalled()
  })

  it('warns that receipt links are shared with whoever gets the file', async () => {
    wrap(<ExportDialog {...baseProps} />)
    await userEvent.click(screen.getByRole('checkbox', { name: /Links para os comprovantes/ }))
    expect(screen.getByText(/Envie só a quem pode vê-los/)).toBeInTheDocument()
  })

  it('says so when there is nothing to export', async () => {
    collect.fetchAllExpenses.mockResolvedValue([])
    wrap(<ExportDialog {...baseProps} />)
    await userEvent.click(screen.getByRole('button', { name: 'Baixar Excel' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não há lançamentos para exportar')
    expect(collect.downloadExcel).not.toHaveBeenCalled()
  })
})

describe('Reports page', () => {
  const open = () =>
    wrap(<AppRoutes />, '/e/aurora/relatorios?de=2026-07-01&ate=2026-12-31&projeto=p1')

  it('offers the four models and a live count', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Relatórios' })).toBeInTheDocument()
    for (const name of [
      'Resumo executivo',
      'Lançamentos detalhados',
      'Por projeto',
      'Contas a pagar',
    ]) {
      expect(screen.getByRole('radio', { name: new RegExp('^' + name) })).toBeInTheDocument()
    }
    expect(await screen.findByText('7 lançamentos')).toBeInTheDocument()
    expect(screen.getByText(/01\/07\/2026 a 31\/12\/2026/)).toBeInTheDocument()
  })

  it('downloads a CSV for the chosen period and project', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Baixar CSV' }))
    await waitFor(() => expect(collect.downloadCsv).toHaveBeenCalled())
    expect(collect.fetchAllExpenses.mock.calls[0]?.[1]).toMatchObject({
      project: 'p1',
      dateFrom: '2026-07-01',
      dateTo: '2026-12-31',
    })
  })

  it('uses the payables query for "Contas a pagar" and leaves out the summary sheets', async () => {
    open()
    await userEvent.click(await screen.findByRole('radio', { name: /^Contas a pagar/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Baixar Excel' }))
    await waitFor(() => expect(collect.downloadExcel).toHaveBeenCalled())
    expect(collect.fetchPayables).toHaveBeenCalled()
    expect(collect.downloadExcel.mock.calls[0]?.[3]).toMatchObject({
      includeSummary: false,
      includeBreakdowns: false,
    })
  })

  it('blocks the download when the period is backwards', async () => {
    wrap(<AppRoutes />, '/e/aurora/relatorios?de=2026-12-31&ate=2026-07-01')
    const excel = await screen.findByRole('button', { name: 'Baixar Excel' })
    expect(excel).toBeDisabled()
    expect(screen.getByText('A data final não pode ser antes da inicial.')).toBeInTheDocument()
  })

  it('is available to a leitor (everyone can export what they can see)', async () => {
    setRole('leitor')
    open()
    expect(await screen.findByRole('button', { name: 'Baixar Excel' })).toBeEnabled()
    const side = screen.getByRole('region', { name: 'O que será baixado' })
    expect(await within(side).findByText('7 lançamentos')).toBeInTheDocument()
  })
})
