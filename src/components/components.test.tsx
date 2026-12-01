import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'
import { Tabs } from './Tabs'
import { Field } from './Field'
import { StatusChip } from './StatusChip'

describe('Dialog', () => {
  it('focuses Cancelar first and closes on Escape', async () => {
    const onClose = vi.fn()
    render(
      <Dialog
        open
        title="Excluir"
        onClose={onClose}
        onConfirm={() => undefined}
        confirmLabel="Excluir"
        danger
      >
        Tem certeza?
      </Dialog>,
    )
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('renders nothing when closed', () => {
    render(
      <Dialog
        open={false}
        title="x"
        onClose={() => undefined}
        onConfirm={() => undefined}
        confirmLabel="ok"
      >
        x
      </Dialog>,
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})

describe('Tabs', () => {
  function Demo() {
    const [v, setV] = useState('a')
    return (
      <Tabs
        label="Seções"
        value={v}
        onChange={setV}
        items={[
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ]}
      />
    )
  }

  it('moves selection with arrow keys', async () => {
    render(<Demo />)
    await userEvent.click(screen.getByRole('tab', { name: 'A' }))
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'B' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'B' })).toHaveFocus()
  })
})

describe('Field', () => {
  it('links the error message to the input', () => {
    render(<Field label="E-mail" error="Informe um e-mail válido." />)
    const input = screen.getByLabelText('E-mail')
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription('Informe um e-mail válido.')
  })
})

describe('StatusChip', () => {
  it('always shows text, not only color', () => {
    render(<StatusChip status="atrasado" />)
    expect(screen.getByText('Atrasado')).toBeInTheDocument()
  })
})
