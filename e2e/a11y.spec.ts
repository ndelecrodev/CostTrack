import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mockBackend } from './support/mock-api'

const PUBLIC = ['/#/entrar', '/#/recuperar']
const PRIVATE = [
  '/#/portfolio',
  '/#/espacos',
  '/#/perfil',
  '/#/ajuda',
  '/#/e/aurora',
  '/#/e/aurora/lancamentos',
  '/#/e/aurora/aprovacoes',
  '/#/e/aurora/projetos',
  '/#/e/aurora/relatorios',
  '/#/e/aurora/equipe',
  '/#/e/aurora/equipe/adicionar',
  '/#/e/aurora/configuracoes/categorias',
  '/#/e/aurora/configuracoes/preferencias',
  '/#/e/aurora/atividade',
]

async function audit(page: Page, path: string, theme: 'light' | 'dark') {
  await page.goto(path)
  await page.evaluate((t) => localStorage.setItem('costtrack-theme', t), theme)
  await page.emulateMedia({ colorScheme: theme })
  await page.reload()
  await expect(page.locator('h1').first()).toBeVisible()
  // let the data settle so skeletons are not what gets audited
  await page.waitForLoadState('networkidle')
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .map((n) => n.target.join(' '))
        .slice(0, 3)
        .join(' | ')}`,
  )
  expect(summary, `${theme} ${path}`).toEqual([])
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`axe ${theme}`, () => {
    for (const path of PUBLIC) {
      test(`public ${path}`, async ({ page }) => {
        await mockBackend(page, { signedIn: false })
        await audit(page, path, theme)
      })
    }
    for (const path of PRIVATE) {
      test(`signed in ${path}`, async ({ page }) => {
        await mockBackend(page)
        await audit(page, path, theme)
      })
    }
  })
}

test.describe('keyboard', () => {
  test('login can be completed without a mouse', async ({ page }) => {
    await mockBackend(page, { signedIn: false })
    await page.goto('/#/entrar')
    await page.getByLabel('E-mail').focus()
    await page.keyboard.type('ana@exemplo.com')
    await page.keyboard.press('Tab')
    await page.keyboard.type('senha-certa-123')
    await page.keyboard.press('Enter')
    await expect(page).not.toHaveURL(/entrar/)
  })

  test('skip link is the first stop and moves focus to the content', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/e/aurora/lancamentos')
    await expect(page.locator('h1').first()).toBeVisible()
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Pular para o conteúdo' })
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('main')).toBeFocused()
  })

  test('every focused control shows a visible focus indicator', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/e/aurora/equipe')
    await expect(page.locator('h1').first()).toBeVisible()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      const visible = await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return true
        const cs = getComputedStyle(el)
        return (
          (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'
        )
      })
      expect(visible, `focus ring on tab stop ${i + 1}`).toBe(true)
    }
  })

  test('dialog traps focus and closes with Escape', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/e/aurora/equipe')
    await page
      .getByRole('button', { name: /Remover Bruno Lima/ })
      .first()
      .click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  })
})

test.describe('reduced motion', () => {
  test('animations and transitions are effectively off', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockBackend(page)
    await page.goto('/#/e/aurora/lancamentos')
    await expect(page.locator('h1').first()).toBeVisible()
    const offenders = await page.evaluate(() => {
      const ms = (v: string) =>
        v
          .split(',')
          .reduce(
            (m, x) => Math.max(m, x.trim().endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000),
            0,
          )
      return [...document.querySelectorAll('*')]
        .filter((el) => {
          const cs = getComputedStyle(el)
          return ms(cs.animationDuration) > 10 || ms(cs.transitionDuration) > 10
        })
        .slice(0, 5)
        .map((el) => el.tagName + '.' + String(el.className))
    })
    expect(offenders).toEqual([])
  })
})
