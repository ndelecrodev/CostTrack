import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Drawer } from './Drawer'

function setup(confirmDiscard = true) {
  const onClose = vi.fn()
  render(
    <Drawer open title="Novo item" onClose={onClose} confirmDiscard={confirmDiscard}>
      {(close) => (
        <form>
          <label>
            Nome
            <input />
          </label>
          <button type="button" onClick={close}>
            Cancelar
          </button>
        </form>
      )}
    </Drawer>,
  )
  return onClose
}

describe('Drawer discard guard', () => {
  it('closes at once when nothing was typed', async () => {
    const onClose = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('asks before throwing away what was typed, whichever way it is closed', async () => {
    const onClose = setup()
    await userEvent.type(screen.getByLabelText('Nome'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(await screen.findByText('Descartar o que você preencheu?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Continuar editando' }))
    expect(onClose).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Escape asks too, and a second Escape only closes the question', async () => {
    const onClose = setup()
    await userEvent.type(screen.getByLabelText('Nome'), 'abc')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText('Descartar o que você preencheu?')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByText('Descartar o que você preencheu?')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not ask when the guard is off', async () => {
    const onClose = setup(false)
    await userEvent.type(screen.getByLabelText('Nome'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
