import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Pagination, pageWindow } from './Pagination'

describe('pageWindow', () => {
  it('lists every page when there are few', () => {
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('collapses distant pages into ellipses', () => {
    expect(pageWindow(1, 18)).toEqual([1, 2, null, 18])
    expect(pageWindow(9, 18)).toEqual([1, null, 8, 9, 10, null, 18])
    expect(pageWindow(18, 18)).toEqual([1, null, 17, 18])
  })
})

describe('Pagination', () => {
  it('marks the current page and navigates', async () => {
    const onChange = vi.fn()
    render(<Pagination page={2} totalPages={5} onChange={onChange} />)
    expect(screen.getByText('2')).toHaveAttribute('aria-current', 'page')
    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    expect(onChange).toHaveBeenCalledWith(3)
    await userEvent.click(screen.getByRole('button', { name: 'Página 5' }))
    expect(onChange).toHaveBeenCalledWith(5)
  })

  it('disables Anterior on the first page and hides itself with one page', () => {
    const { rerender } = render(<Pagination page={1} totalPages={3} onChange={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    rerender(<Pagination page={1} totalPages={1} onChange={() => undefined} />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})
