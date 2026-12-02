import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Field, Select, splitRequired } from './Field'

describe('required marker', () => {
  it('splits the asterisk from the label text', () => {
    expect(splitRequired('Descrição *')).toEqual({ text: 'Descrição', required: true })
    expect(splitRequired('Nome do projeto*')).toEqual({ text: 'Nome do projeto', required: true })
    expect(splitRequired('Observações')).toEqual({ text: 'Observações', required: false })
  })

  it('colours the asterisk, hides it from screen readers and flags the control as required', () => {
    render(
      <>
        <Field label="Descrição *" />
        <Select label="Projeto *">
          <option>a</option>
        </Select>
        <Field label="Notas" />
      </>,
    )
    const star = screen.getAllByText('*')[0] as HTMLElement
    expect(star).toHaveAttribute('aria-hidden', 'true')
    expect(star.className).toMatch(/required/)
    expect(screen.getByLabelText('Descrição *')).toHaveAttribute('aria-required', 'true')
    expect(screen.getByLabelText('Projeto *')).toHaveAttribute('aria-required', 'true')
    expect(screen.getByLabelText('Notas')).not.toHaveAttribute('aria-required')
  })
})
