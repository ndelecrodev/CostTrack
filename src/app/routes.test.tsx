import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/Toast'
import type { Account, Profile, Space } from '@/features/workspaces/api'
import type { AuthStatus } from '@/features/auth/AuthProvider'
import { AppRoutes } from './router'

const state = vi.hoisted(() => ({
  auth: { status: 'signed-in', expired: false } as { status: string; expired: boolean },
  account: null as unknown,
  signIn: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: state.auth.status,
    expired: state.auth.expired,
    session: null,
    userId: 'u1',
    signOut: state.signOut,
    clearExpired: () => undefined,
  }),
}))

vi.mock('@/features/auth/api', () => ({
  signIn: (...a: unknown[]) => state.signIn(...a),
  requestPasswordReset: vi.fn(),
  getSession: vi.fn(),
  exchangeRecoveryCode: vi.fn(),
  updatePassword: vi.fn(),
}))

vi.mock('@/features/approvals/hooks', () => ({ usePendingCounts: () => ({}) }))

vi.mock('@/features/workspaces/hooks', () => ({
  useAccount: () => ({
    data: state.account,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useSpaceStats: () => ({ data: undefined }),
  useCreateWorkspace: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetArchived: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'u1',
  email: 'ana@exemplo.com',
  full_name: 'Ana Souza',
  is_owner: false,
  active: true,
  blocked: false,
  ...over,
})

const space = (id: string, name: string, role: Space['role'], archived = false): Space => ({
  id,
  name,
  description: null,
  archived,
  role,
})

function setAccount(a: Account) {
  state.account = a
}

function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

const setAuth = (status: AuthStatus, expired = false) => {
  state.auth = { status, expired }
}

beforeEach(() => {
  state.signIn.mockReset()
  state.signOut.mockReset()
  setAuth('signed-in')
  setAccount({
    profile: profile(),
    spaces: [
      space('aurora', 'Clínica Aurora', 'admin'),
      space('pixel', 'Estúdio Pixel', 'gestor'),
      space('norte', 'Norte Consultoria', 'leitor'),
    ],
  })
})

describe('access', () => {
  it('sends signed-out visitors to the login', () => {
    setAuth('signed-out')
    renderAt('/e/aurora')
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('shows the session-expired screen when the session ended on its own', () => {
    setAuth('signed-out', true)
    renderAt('/e/aurora')
    expect(screen.getByRole('heading', { name: 'Sua sessão expirou' })).toBeInTheDocument()
  })

  it('never shows data to a blocked account', () => {
    setAccount({
      profile: profile({ blocked: true }),
      spaces: [space('aurora', 'Clínica Aurora', 'admin')],
    })
    renderAt('/e/aurora')
    expect(screen.getByRole('heading', { name: 'Acesso suspenso' })).toBeInTheDocument()
    expect(screen.queryByText('Clínica Aurora')).not.toBeInTheDocument()
  })

  it('shows the account e-mail to an account without a space', () => {
    setAccount({ profile: profile({ active: false }), spaces: [] })
    renderAt('/e/aurora')
    expect(screen.getByText('Você ainda não está em nenhum espaço')).toBeInTheDocument()
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument()
  })

  it('lets the owner without a space create the first one', () => {
    setAccount({ profile: profile({ is_owner: true }), spaces: [] })
    renderAt('/')
    expect(screen.getByRole('heading', { name: /Bem-vindo ao CostTrack/ })).toBeInTheDocument()
  })

  it('gives a friendly 404 for a workspace the person is not part of', () => {
    renderAt('/e/alheio')
    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('workspace shell', () => {
  it('shows the workspace eyebrow and the admin menu', async () => {
    renderAt('/e/aurora')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Visão geral' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Clínica Aurora').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Equipe/ }).length).toBeGreaterThan(0)
  })

  it('hides restricted items for a leitor', async () => {
    renderAt('/e/norte')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('link', { name: /Equipe/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Configurações/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Aprovações/ })).not.toBeInTheDocument()
  })

  it('changes the theme from the user area of the menu', async () => {
    renderAt('/e/aurora')
    const btn = await screen.findByRole('button', { name: /^Tema: .*Trocar$/ })
    const before = localStorage.getItem('costtrack-theme')
    await userEvent.click(btn)
    expect(localStorage.getItem('costtrack-theme')).not.toBe(before)
    expect(screen.queryByRole('group', { name: 'Tema da interface' })).not.toBeInTheDocument()
  })

  it('pins and unpins the menu, remembering the choice', async () => {
    renderAt('/e/aurora')
    const nav = (await screen.findAllByRole('navigation', { name: 'Principal' }))[0] as HTMLElement
    expect(nav).toHaveAttribute('data-pinned', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Desafixar o menu lateral' }))
    expect(nav).toHaveAttribute('data-pinned', 'false')
    expect(localStorage.getItem('costtrack-sidebar')).toBe('0')
    expect(screen.getByRole('button', { name: 'Fixar o menu lateral' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('switches theme and persists it from the profile', async () => {
    renderAt('/perfil')
    await userEvent.click(await screen.findByRole('radio', { name: 'Escuro' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem('costtrack-theme')).toBe('dark')
  })

  it('signs out from the sidebar', async () => {
    renderAt('/e/aurora')
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'Sair da conta' }))[0] as HTMLElement,
    )
    expect(state.signOut).toHaveBeenCalled()
  })

  it('redirects "/" to the last used workspace', async () => {
    localStorage.setItem('costtrack-ws', 'pixel')
    renderAt('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Visão geral' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Estúdio Pixel').length).toBeGreaterThan(0)
  })
})

describe('spaces screen', () => {
  it('lets only the owner create spaces', async () => {
    setAccount({
      profile: profile({ is_owner: true }),
      spaces: [space('aurora', 'Clínica Aurora', 'admin')],
    })
    renderAt('/espacos')
    expect(await screen.findByRole('link', { name: /Novo espaço/ })).toBeInTheDocument()
  })

  it('hides "Novo espaço" for regular accounts', async () => {
    renderAt('/espacos')
    expect(await screen.findByRole('heading', { name: 'Espaços de trabalho' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Novo espaço/ })).not.toBeInTheDocument()
  })

  it('lists archived spaces separately', async () => {
    setAccount({
      profile: profile(),
      spaces: [space('a', 'Ativo', 'admin'), space('x', 'Casa 2025', 'admin', true)],
    })
    renderAt('/espacos')
    expect(await screen.findByRole('heading', { name: 'Arquivados' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reativar' })).toBeInTheDocument()
  })
})

describe('login form', () => {
  beforeEach(() => setAuth('signed-out'))

  it('validates before calling the server', async () => {
    renderAt('/entrar')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument()
    expect(screen.getByText('Informe sua senha.')).toBeInTheDocument()
    expect(state.signIn).not.toHaveBeenCalled()
  })

  it('shows one generic message when the login fails', async () => {
    state.signIn.mockRejectedValue(new Error('Invalid login credentials'))
    renderAt('/entrar')
    await userEvent.type(screen.getByLabelText('E-mail'), 'voce@empresa.com')
    await userEvent.type(screen.getByLabelText('Senha'), 'qualquer')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
    await waitFor(() => expect(state.signIn).toHaveBeenCalledWith('voce@empresa.com', 'qualquer'))
  })

  it('toggles password visibility', async () => {
    renderAt('/entrar')
    const input = screen.getByLabelText('Senha')
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(input).toHaveAttribute('type', 'text')
  })
})
