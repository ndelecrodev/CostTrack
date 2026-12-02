import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/Toast'
import { AppRoutes } from '@/app/router'
import type { Account } from '@/features/workspaces/api'
import type { ExpenseRow, Lookups } from './api'

const api = vi.hoisted(() => ({
  listExpenses: vi.fn(),
  getExpense: vi.fn(),
  fetchLookups: vi.fn(),
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  setExpensesPaid: vi.fn(),
  deleteExpenses: vi.fn(),
  restoreExpenses: vi.fn(),
  saveReceipt: vi.fn(),
  removeReceipt: vi.fn(),
  signedReceiptUrl: vi.fn(),
}))

vi.mock('./api', () => api)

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

vi.mock('@/features/approvals/hooks', () => ({ usePendingCounts: () => ({}) }))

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
  projects: [
    { id: 'p1', name: 'App Mobile', archived: false },
    { id: 'p2', name: 'Projeto Antigo', archived: true },
  ],
  categories: [
    { id: 'c1', name: 'Pessoas', active: true },
    { id: 'c2', name: 'Marketing', active: true },
  ],
  vendors: [{ id: 'v1', name: 'Vercel', default_currency: 'USD' }],
  settings: {
    approval_required: true,
    approval_limit: '5000.00',
    default_usd_rate: '5.54',
    alert_pct: 70,
  },
}

const row = (over: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id: 'e1',
  workspace_id: 'aurora',
  project_id: 'p1',
  category_id: 'c1',
  vendor_id: null,
  description: 'Freelancers design',
  occurred_on: '2026-12-01',
  due_date: null,
  amount_original: '12800.00',
  currency: 'BRL',
  fx_rate: null,
  amount_brl: '12800.00',
  status: 'a_pagar',
  status_display: 'a_pagar',
  paid_on: null,
  recurrence: 'none',
  installments_total: null,
  installment_number: null,
  notes: null,
  receipt_path: null,
  rejection_reason: null,
  created_by: 'u1',
  created_at: '2026-11-30T12:00:00Z',
  project_name: 'App Mobile',
  category_name: 'Pessoas',
  vendor_name: null,
  created_by_name: 'Ana',
  ...over,
})

const rows = [
  row(),
  row({
    id: 'e2',
    description: 'Pentest',
    status: 'em_aprovacao',
    status_display: 'em_aprovacao',
    amount_brl: '9800.00',
    amount_original: '9800.00',
    created_by: 'other',
  }),
]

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
  sessionStorage.clear()
  for (const fn of Object.values(api)) fn.mockReset()
  api.listExpenses.mockResolvedValue({ rows, total: 2 })
  api.fetchLookups.mockResolvedValue(lookups)
  api.getExpense.mockResolvedValue(rows[0])
  setRole('admin')
})

describe('expense list', () => {
  it('shows rows with totals and the approval note', async () => {
    renderAt('/e/aurora/lancamentos')
    expect((await screen.findAllByText('Freelancers design')).length).toBeGreaterThan(0)
    expect(screen.getByText(/2 de 2 lançamentos/)).toBeInTheDocument()
    expect(screen.getByText(/R\$ 22\.600,00/)).toBeInTheDocument()
    expect(screen.getByText(/inclui R\$ 9\.800,00 em aprovação/)).toBeInTheDocument()
  })

  it('hides every write control from a leitor', async () => {
    setRole('leitor')
    renderAt('/e/aurora/lancamentos')
    await screen.findAllByText('Freelancers design')
    expect(screen.queryByRole('link', { name: /Novo lançamento/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ações do lançamento/ })).not.toBeInTheDocument()
  })

  it('asks the database for the filter chosen, scoped to the workspace', async () => {
    renderAt('/e/aurora/lancamentos')
    await screen.findAllByText('Freelancers design')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'atrasado')
    await waitFor(() =>
      expect(api.listExpenses).toHaveBeenLastCalledWith(
        'aurora',
        expect.objectContaining({ status: 'atrasado', page: 1 }),
      ),
    )
  })

  it('marks the selected rows as paid', async () => {
    api.setExpensesPaid.mockResolvedValue(2)
    renderAt('/e/aurora/lancamentos')
    await screen.findAllByText('Freelancers design')
    await userEvent.click(
      screen.getAllByRole('checkbox', { name: 'Selecionar todos' })[0] as HTMLElement,
    )
    expect(screen.getByText('2 selecionados')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Marcar como pago' }))
    await waitFor(() => expect(api.setExpensesPaid).toHaveBeenCalledWith(['e1', 'e2'], true))
    expect(await screen.findByText('2 marcados como pagos.')).toBeInTheDocument()
  })

  it('confirms before deleting and offers undo', async () => {
    api.deleteExpenses.mockResolvedValue(1)
    api.restoreExpenses.mockResolvedValue(1)
    renderAt('/e/aurora/lancamentos')
    await screen.findAllByText('Freelancers design')
    await userEvent.click(
      screen.getAllByRole('button', {
        name: 'Ações do lançamento Freelancers design',
      })[0] as HTMLElement,
    )
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir…' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(api.deleteExpenses).toHaveBeenCalledWith(['e1']))
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(api.restoreExpenses).toHaveBeenCalledWith(['e1']))
  })

  it('opens the new-expense form with the N shortcut and focuses search with /', async () => {
    renderAt('/e/aurora/lancamentos')
    await screen.findAllByText('Freelancers design')
    await userEvent.keyboard('/')
    expect(screen.getByLabelText('Buscar lançamentos')).toHaveFocus()
    ;(document.activeElement as HTMLElement).blur() // leave the search box
    await userEvent.keyboard('n')
    expect(await screen.findByRole('dialog', { name: 'Novo lançamento' })).toBeInTheDocument()
  })
})

describe('expense form', () => {
  it('shows validation errors and does not call the database', async () => {
    renderAt('/e/aurora/lancamentos/novo')
    await screen.findByRole('dialog', { name: 'Novo lançamento' })
    await userEvent.click(await screen.findByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Informe a descrição.')).toBeInTheDocument()
    expect(screen.getByText('Escolha o projeto.')).toBeInTheDocument()
    expect(screen.getByText('Informe um valor maior que zero.')).toBeInTheDocument()
    expect(api.createExpense).not.toHaveBeenCalled()
  })

  it('creates an expense with exact money and tells when it needs approval', async () => {
    api.createExpense.mockResolvedValue({ id: 'new', status: 'em_aprovacao' })
    renderAt('/e/aurora/lancamentos/novo')
    await screen.findByRole('dialog', { name: 'Novo lançamento' })
    await userEvent.type(await screen.findByLabelText('Descrição *'), 'Campanha de lançamento')
    await userEvent.selectOptions(screen.getByLabelText('Projeto *'), 'p1')
    await userEvent.selectOptions(screen.getByLabelText('Categoria *'), 'c2')
    await userEvent.type(screen.getByLabelText('Valor *'), '9.800,00')
    expect(screen.getByText(/Este valor passa por aprovação/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(api.createExpense).toHaveBeenCalled())
    const [ws, payload] = api.createExpense.mock.calls[0] as [string, Record<string, unknown>]
    expect(ws).toBe('aurora')
    expect(payload).toMatchObject({
      description: 'Campanha de lançamento',
      project_id: 'p1',
      category_id: 'c2',
      amount_original: '9800.00',
      currency: 'BRL',
      fx_rate: null,
    })
    expect(await screen.findByText('Lançamento enviado para aprovação.')).toBeInTheDocument()
  })

  it('never offers archived projects for a new expense', async () => {
    renderAt('/e/aurora/lancamentos/novo')
    const select = await screen.findByLabelText('Projeto *')
    expect(within(select).queryByRole('option', { name: 'Projeto Antigo' })).not.toBeInTheDocument()
    expect(within(select).getByRole('option', { name: 'App Mobile' })).toBeInTheDocument()
  })

  it('asks for the exchange rate in USD and shows the amount in reais', async () => {
    renderAt('/e/aurora/lancamentos/novo')
    await userEvent.selectOptions(await screen.findByLabelText('Moeda'), 'USD')
    expect(screen.getByLabelText(/Cotação do dia/)).toHaveValue('5,54')
    await userEvent.type(screen.getByLabelText('Valor *'), '100')
    expect(screen.getByText('R$ 554,00')).toBeInTheDocument()
  })

  it('keeps a draft in the session while typing', async () => {
    renderAt('/e/aurora/lancamentos/novo')
    await userEvent.type(await screen.findByLabelText('Descrição *'), 'Rascunho')
    await waitFor(() =>
      expect(sessionStorage.getItem('costtrack-draft-expense:aurora')).toContain('Rascunho'),
    )
  })

  it('opens an existing expense read-only for a leitor', async () => {
    setRole('leitor')
    renderAt('/e/aurora/lancamentos/e1')
    const dialog = await screen.findByRole('dialog', { name: 'Lançamento' })
    expect(await within(dialog).findByLabelText('Descrição *')).toBeDisabled()
    expect(within(dialog).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
  })
})

describe('hostile text from the database', () => {
  const payloads = [
    '<img src=x onerror="window.__pwned=1">',
    '<script>window.__pwned=1</script>',
    '"><svg onload="window.__pwned=1">',
    '=HYPERLINK("http://evil.example","clique")',
  ]

  it.each(payloads)('shows %s as plain text and creates no elements', async (payload) => {
    api.listExpenses.mockResolvedValue({
      rows: [
        row({
          id: 'x1',
          description: payload,
          vendor_name: payload,
          project_name: payload,
          category_name: payload,
          created_by_name: payload,
          notes: payload,
        }),
      ],
      total: 1,
    })
    const { container } = renderAt('/e/aurora/lancamentos')
    expect((await screen.findAllByText(payload)).length).toBeGreaterThan(0)
    expect(
      container.querySelector('img[src="x"], script, svg[onload], [onerror], [onload]'),
    ).toBeNull()
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
  })
})
