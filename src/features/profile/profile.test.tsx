import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ToastProvider } from '@/components/Toast'
import type { Account } from '@/features/workspaces/api'
import { changePasswordSchema, passwordChecks, passwordStrength } from './schemas'

const api = vi.hoisted(() => ({ updateOwnName: vi.fn(), verifyPassword: vi.fn() }))
vi.mock('./api', () => api)
const auth = vi.hoisted(() => ({ updatePassword: vi.fn(), signOut: vi.fn() }))
vi.mock('@/features/auth/api', async (orig) => ({
  ...(await orig<typeof import('@/features/auth/api')>()),
  updatePassword: auth.updatePassword,
}))
vi.mock('@/features/approvals/hooks', () => ({ usePendingCounts: () => ({}) }))
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'signed-in',
    expired: false,
    session: null,
    userId: 'u1',
    signOut: auth.signOut,
    clearExpired: () => undefined,
  }),
}))

const account: Account = {
  profile: {
    id: 'u1',
    email: 'ana@exemplo.com',
    full_name: 'Ana Souza',
    is_owner: false,
    active: true,
    blocked: false,
  },
  spaces: [
    { id: 'aurora', name: 'Clínica Aurora', description: null, archived: false, role: 'gestor' },
  ],
}
vi.mock('@/features/workspaces/hooks', () => ({
  useAccount: () => ({
    data: account,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useSpaceStats: () => ({ data: undefined }),
  useCreateWorkspace: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetArchived: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

function renderPage() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ToastProvider>
        <MemoryRouter initialEntries={['/perfil']}>
          <AppRoutes />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.updateOwnName.mockReset().mockResolvedValue(undefined)
  api.verifyPassword.mockReset().mockResolvedValue(true)
  auth.updatePassword.mockReset().mockResolvedValue(undefined)
  auth.signOut.mockReset().mockResolvedValue(undefined)
})

async function fillPasswords(
  user: ReturnType<typeof userEvent.setup>,
  current: string,
  next: string,
) {
  await user.type(await screen.findByLabelText('Senha atual'), current)
  await user.type(screen.getByLabelText('Nova senha'), next)
  await user.type(screen.getByLabelText('Repita a nova senha'), next)
  await user.click(screen.getByRole('button', { name: 'Atualizar senha' }))
}

describe('profile page', () => {
  it('updates only the name', async () => {
    const user = userEvent.setup()
    renderPage()
    const name = await screen.findByLabelText('Nome')
    await user.clear(name)
    await user.type(name, 'Ana Souza Lima')
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }))
    await waitFor(() => expect(api.updateOwnName).toHaveBeenCalledWith('u1', 'Ana Souza Lima'))
    expect(screen.getByLabelText('E-mail de acesso')).toHaveAttribute('readonly')
  })

  it('rejects an empty name without calling the database', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.clear(await screen.findByLabelText('Nome'))
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }))
    expect(await screen.findByText('Informe seu nome.')).toBeInTheDocument()
    expect(api.updateOwnName).not.toHaveBeenCalled()
  })

  it('reauthenticates before changing the password', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillPasswords(user, 'senhaAtual1', 'NovaSenha123!')
    await waitFor(() => expect(auth.updatePassword).toHaveBeenCalledWith('NovaSenha123!'))
    expect(api.verifyPassword).toHaveBeenCalledWith('ana@exemplo.com', 'senhaAtual1')
  })

  it('does not change the password when the current one is wrong', async () => {
    api.verifyPassword.mockResolvedValue(false)
    const user = userEvent.setup()
    renderPage()
    await fillPasswords(user, 'errada', 'NovaSenha123!')
    expect(await screen.findByText('A senha atual não confere.')).toBeInTheDocument()
    expect(auth.updatePassword).not.toHaveBeenCalled()
  })

  it('signs out of every device', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Sair em todos os dispositivos' }))
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith('global'))
  })

  it('switches the theme', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'Escuro' }))
    expect(screen.getByRole('radio', { name: 'Escuro' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('password rules', () => {
  const base = { current: 'atual12345', confirm: 'NovaSenha123!' }
  it('accepts a strong, different password', () => {
    expect(changePasswordSchema.safeParse({ ...base, password: 'NovaSenha123!' }).success).toBe(
      true,
    )
  })
  it.each(['curta1', 'semnumeroaqui', '1234567890123'])('rejects %s', (password) => {
    expect(changePasswordSchema.safeParse({ ...base, password, confirm: password }).success).toBe(
      false,
    )
  })
  it('rejects reusing the current password', () => {
    expect(
      changePasswordSchema.safeParse({
        current: 'Igual12345!',
        password: 'Igual12345!',
        confirm: 'Igual12345!',
      }).success,
    ).toBe(false)
  })
  it('rates strength from the checklist', () => {
    expect(passwordStrength('abc')).toBe('fraca')
    expect(passwordStrength('Abcdefghij1')).toBe('média')
    expect(passwordStrength('Abcdefghij1!')).toBe('forte')
    expect(passwordChecks('Abcdefghij1!').every((c) => c.ok)).toBe(true)
  })
})
