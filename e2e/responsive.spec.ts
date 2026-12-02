import { expect, test } from '@playwright/test'
import { mockBackend } from './support/mock-api'

const SCREENS = [
  '#/portfolio',
  '#/espacos',
  '#/perfil',
  '#/e/aurora',
  '#/e/aurora/lancamentos',
  '#/e/aurora/aprovacoes',
  '#/e/aurora/projetos',
  '#/e/aurora/projetos/p1',
  '#/e/aurora/relatorios',
  '#/e/aurora/equipe',
  '#/e/aurora/configuracoes/categorias',
  '#/e/aurora/configuracoes/fornecedores',
  '#/e/aurora/configuracoes/preferencias',
  '#/e/aurora/configuracoes/espaco',
  '#/e/aurora/atividade',
]
const SIZES = [
  { width: 320, height: 640 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]

test.describe('no screen scrolls sideways', () => {
  // the sizes are set below, so one project is enough
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, 'runs once, on the desktop project')

  for (const size of SIZES) {
    test(`at ${size.width} px`, async ({ page }) => {
      await page.setViewportSize(size)
      await mockBackend(page)
      for (const hash of SCREENS) {
        await page.goto(`/${hash}`)
        await expect(page.locator('h1').first()).toBeVisible()
        await page.waitForLoadState('networkidle')
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, `${hash} at ${size.width}px`).toBeLessThanOrEqual(0)
      }
    })
  }
})

test.describe('tables become cards on phones', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1000, 'runs once, on the desktop project')

  test('categories show one block per row, without sideways scrolling inside', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await mockBackend(page)
    await page.goto('/#/e/aurora/configuracoes/categorias')
    const table = page.getByRole('table', { name: 'Categorias' })
    await expect(table).toBeVisible()
    const box = await table.boundingBox()
    expect(box?.width ?? 0).toBeLessThanOrEqual(390)
    await expect(table.locator('td[data-label="Lançamentos"]').first()).toBeVisible()
  })
})
