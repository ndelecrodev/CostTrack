import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { RouteEffects, documentTitle, scrollKey } from './RouteEffects'

describe('scrollKey', () => {
  it('treats a form drawer as part of the page behind it', () => {
    expect(scrollKey('/e/a/lancamentos/novo')).toBe('/e/a/lancamentos')
    expect(scrollKey('/e/a/lancamentos/123')).toBe('/e/a/lancamentos')
    expect(scrollKey('/e/a/lancamentos/123/comprovante')).toBe('/e/a/lancamentos')
    expect(scrollKey('/e/a/projetos/novo')).toBe('/e/a/projetos')
    expect(scrollKey('/e/a/projetos/p1/editar')).toBe('/e/a/projetos/p1')
    expect(scrollKey('/e/a/equipe/adicionar')).toBe('/e/a/equipe')
  })

  it('gives different screens different keys', () => {
    expect(scrollKey('/e/a/projetos')).not.toBe(scrollKey('/e/a/projetos/p1'))
    expect(scrollKey('/e/a/equipe')).not.toBe(scrollKey('/e/a/atividade'))
  })
})

describe('documentTitle', () => {
  it('puts the screen first and the product last', () => {
    expect(documentTitle('Lançamentos')).toBe('Lançamentos · CostTrack')
    expect(documentTitle('  ')).toBe('CostTrack')
    expect(documentTitle(null)).toBe('CostTrack')
  })
})

describe('RouteEffects', () => {
  it('names the browser tab after the heading on the page', async () => {
    render(
      <MemoryRouter>
        <RouteEffects />
        <h1>Aprovações</h1>
      </MemoryRouter>,
    )
    await new Promise((r) => setTimeout(r, 60))
    expect(document.title).toBe('Aprovações · CostTrack')
  })
})
