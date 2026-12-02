import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { RouteEffects } from '@/app/RouteEffects'
import { HelpPage } from './HelpPage'

vi.mock('@/app/Shell', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}))

describe('help page', () => {
  it('covers the topics a new person needs', () => {
    render(
      <MemoryRouter>
        <HelpPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Central de ajuda' })).toBeInTheDocument()
    for (const name of [
      'Primeiros passos',
      'Como registrar um custo',
      'O que significa cada status',
      'Aprovações',
      'Atalhos de teclado',
      'Algo deu errado?',
    ]) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
    expect(screen.getByText('Em aprovação')).toBeInTheDocument()
  })
})

describe('? shortcut', () => {
  function app() {
    return render(
      <MemoryRouter initialEntries={['/qualquer']}>
        <RouteEffects />
        <Routes>
          <Route path="/ajuda" element={<p>ajuda aberta</p>} />
          <Route path="*" element={<input aria-label="campo" />} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('opens the help from any screen', async () => {
    app()
    await userEvent.keyboard('?')
    expect(await screen.findByText('ajuda aberta')).toBeInTheDocument()
  })

  it('stays quiet while typing in a field', async () => {
    app()
    await userEvent.type(screen.getByLabelText('campo'), '?')
    expect(screen.queryByText('ajuda aberta')).not.toBeInTheDocument()
  })
})
