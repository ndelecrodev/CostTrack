import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'
import type { ExpenseRow } from '@/features/expenses/api'
import { splitSummary } from './api'

const api = vi.hoisted(() => ({
  listQueue: vi.fn(),
  countPending: vi.fn(),
  listDecisions: vi.fn(),
  countDecisions: vi.fn(),
  approveExpense: vi.fn(),
  rejectExpense: vi.fn(),
  resubmitExpense: vi.fn(),
  splitSummary: (s: string) => s,
}))

vi.mock('./api', async (orig) => {
  const real = await orig<typeof import('./api')>()
  return { ...api, splitSummary: real.splitSummary }
})

vi.mock('@/features/expenses/api', async (orig) => {
  const real = await orig<typeof import('@/features/expenses/api')>()
  return {
    ...real,
    fetchLookups: vi.fn().mockResolvedValue({
      projects: [],
      categories: [],
      vendors: [],
      settings: {
        approval_required: true,
        approval_limit: '5000.00',
        default_usd_rate: '5.54',
        alert_pct: 70,
      },
    }),
  }
})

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

const pendingRow = (over: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id: 'a1',
  workspace_id: 'aurora',
  project_id: 'p1',
  category_id: 'c1',
  vendor_id: null,
  description: 'Campanha de mídia paga',
  occurred_on: '2026-11-28',
  due_date: null,
  amount_original: '21000.00',
  currency: 'BRL',
  fx_rate: null,
  amount_brl: '21000.00',
  status: 'em_aprovacao',
  status_display: 'em_aprovacao',
  paid_on: null,
  recurrence: 'none',
  installments_total: null,
  installment_number: null,
  notes: 'Desconto de 8% para pagamento antecipado.',
  receipt_path: null,
  rejection_reason: null,
  created_by: 'u2',
  created_at: '2026-11-28T10:00:00Z',
  project_name: 'App Mobile',
  category_name: 'Marketing',
  vendor_name: 'Agência Norte',
  created_by_name: 'Rafael Souza',
  ...over,
})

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

function renderPage() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ToastProvider>
        <MemoryRouter initialEntries={['/e/aurora/aprovacoes']}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  for (const fn of Object.values(api))
    if (typeof fn === 'function' && 'mockReset' in fn) fn.mockReset()
  api.listQueue.mockResolvedValue([
    pendingRow(),
    pendingRow({
      id: 'a2',
      description: 'Pentest',
      amount_brl: '9800.00',
      amount_original: '9800.00',
      notes: null,
    }),
    pendingRow({
      id: 'r1',
      description: 'Workshop de UX',
      status: 'recusado',
      status_display: 'recusado',
      rejection_reason: 'Fora do escopo do trimestre',
      amount_brl: '7200.00',
    }),
  ])
  api.countPending.mockResolvedValue(2)
  api.listDecisions.mockResolvedValue([
    {
      id: 1,
      at: '2026-11-30T12:14:00Z',
      decision: 'aprovado',
      who: 'Nicolas Delecrode',
      title: 'Vercel Pro',
      reason: null,
      amount: '554.00',
    },
  ])
  api.countDecisions.mockResolvedValue({ approved: 14, rejected: 1 })
  setRole('admin')
})

describe('approvals queue', () => {
  it('shows pending requests, totals and the rejected list', async () => {
    renderPage()
    expect(await screen.findByText('Campanha de mídia paga')).toBeInTheDocument()
    expect(screen.getByText('2 pedidos')).toBeInTheDocument()
    expect(screen.getByText('R$ 30.800,00')).toBeInTheDocument()
    expect(screen.getByText(/Desconto de 8%/)).toBeInTheDocument()
    expect(screen.getByText('Nenhuma justificativa informada.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Recusados aguardando ajuste' })).toBeInTheDocument()
    expect(screen.getByText(/Fora do escopo do trimestre/)).toBeInTheDocument()
    expect(await screen.findByText('14')).toBeInTheDocument()
  })

  it('shows the decision history to admins', async () => {
    renderPage()
    const table = await screen.findByRole('table', { name: 'Decisões de aprovação recentes' })
    expect(within(table).getByText('Vercel Pro')).toBeInTheDocument()
    expect(within(table).getByText('Aprovado')).toBeInTheDocument()
    expect(within(table).getByText('R$ 554,00')).toBeInTheDocument()
  })

  it('approves a request', async () => {
    api.approveExpense.mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('Campanha de mídia paga')
    await userEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0] as HTMLElement)
    await waitFor(() => expect(api.approveExpense).toHaveBeenCalledWith('a1'))
    expect(await screen.findByText(/aprovado\. Já aparece em A pagar/)).toBeInTheDocument()
  })

  it('shows the database message when an admin cannot approve their own request', async () => {
    api.approveExpense.mockRejectedValue({
      code: '42501',
      message: 'Você não pode aprovar o próprio pedido. Peça a outro administrador.',
    })
    renderPage()
    await screen.findByText('Campanha de mídia paga')
    await userEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0] as HTMLElement)
    expect(await screen.findByText(/Você não pode aprovar o próprio pedido/)).toBeInTheDocument()
  })

  it('requires a reason to reject and offers undo', async () => {
    api.rejectExpense.mockResolvedValue(undefined)
    api.resubmitExpense.mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('Campanha de mídia paga')
    await userEvent.click(screen.getAllByRole('button', { name: 'Recusar…' })[0] as HTMLElement)
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar recusa' }))
    expect(await screen.findByText(/Escreva o motivo/)).toBeInTheDocument()
    expect(api.rejectExpense).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText(/Motivo da recusa/), 'Valor acima do combinado')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar recusa' }))
    await waitFor(() =>
      expect(api.rejectExpense).toHaveBeenCalledWith('a1', 'Valor acima do combinado'),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(api.resubmitExpense).toHaveBeenCalledWith('a1'))
  })

  it('resubmits a rejected request', async () => {
    api.resubmitExpense.mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('Workshop de UX')
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar' }))
    await waitFor(() => expect(api.resubmitExpense).toHaveBeenCalledWith('r1'))
  })
})

describe('approvals by role', () => {
  it('gestor only sees their own requests and no decision buttons', async () => {
    setRole('gestor')
    renderPage()
    await screen.findByText('Campanha de mídia paga')
    expect(api.listQueue).toHaveBeenCalledWith('aurora', 'u1')
    expect(screen.queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recusar…' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('table', { name: 'Decisões de aprovação recentes' }),
    ).not.toBeInTheDocument()
    expect(api.listDecisions).not.toHaveBeenCalled()
  })

  it('leitor gets the permission screen and no data is requested', async () => {
    setRole('leitor')
    renderPage()
    expect(
      await screen.findByRole('heading', { name: 'Você não tem permissão' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Campanha de mídia paga')).not.toBeInTheDocument()
  })
})

describe('splitSummary', () => {
  it('separates the title from the rejection reason', () => {
    expect(splitSummary('Pentest — motivo: caro demais')).toEqual({
      title: 'Pentest',
      reason: 'caro demais',
    })
    expect(splitSummary('Pentest')).toEqual({ title: 'Pentest', reason: null })
  })
})
