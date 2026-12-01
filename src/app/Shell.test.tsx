import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ToastProvider } from '@/components/Toast'
import { AppRoutes } from './router'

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

describe('Shell', () => {
  it('shows the workspace eyebrow and admin menu', () => {
    renderAt('/e/aurora')
    expect(screen.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeInTheDocument()
    expect(screen.getAllByText('Clínica Aurora').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /Equipe/ }).length).toBeGreaterThan(0)
  })

  it('hides restricted items for leitor', () => {
    renderAt('/e/norte')
    expect(screen.queryByRole('link', { name: /Equipe/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Configurações/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Aprovações/ })).not.toBeInTheDocument()
  })

  it('shows a friendly 404 for a workspace the person is not part of', () => {
    renderAt('/e/alheio')
    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })

  it('switches theme and persists it', async () => {
    renderAt('/e/aurora')
    await userEvent.click(screen.getByRole('button', { name: 'Tema Escuro' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem('costtrack-theme')).toBe('dark')
  })
})
