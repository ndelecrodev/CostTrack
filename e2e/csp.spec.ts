import { expect, test } from '@playwright/test'
import { mockBackend } from './support/mock-api'

const PAGES = [
  '/#/entrar',
  '/#/portfolio',
  '/#/e/aurora',
  '/#/e/aurora/lancamentos',
  '/#/e/aurora/lancamentos/novo',
  '/#/e/aurora/aprovacoes',
  '/#/e/aurora/projetos',
  '/#/e/aurora/relatorios',
  '/#/e/aurora/equipe',
  '/#/e/aurora/configuracoes/preferencias',
  '/#/e/aurora/atividade',
  '/#/perfil',
]

test('the production page ships a strict CSP and no screen breaks it', async ({ page }) => {
  await mockBackend(page)
  const violations: string[] = []
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text())
  })
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(
        `Refused to load ${e.blockedURI} (${e.violatedDirective}) at ${e.sourceFile}:${e.lineNumber}`,
      )
    })
  })

  await page.goto('/#/entrar')
  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content')
  expect(policy).toContain("script-src 'self'")
  expect(policy).toContain('https://mock.supabase.test')
  expect(policy).not.toMatch(/script-src[^;]*unsafe/)

  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
  }
  expect(violations).toEqual([])
})

test('the Excel export still works under the CSP', async ({ page }) => {
  await mockBackend(page)
  const violations: string[] = []
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text())
  })
  await page.goto('/#/portfolio')
  const exportButton = page.getByRole('button', { name: 'Exportar' })
  await expect(exportButton).toBeEnabled()
  const download = page.waitForEvent('download')
  await exportButton.click()
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/)
  expect(violations).toEqual([])
})

test('the PDF report downloads from Reports under the CSP', async ({ page }) => {
  await mockBackend(page)
  const violations: string[] = []
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text())
  })
  await page.goto('/#/e/aurora/relatorios')
  const button = page.getByRole('button', { name: 'Baixar PDF' })
  await expect(button).toBeEnabled()
  const download = page.waitForEvent('download')
  await button.click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^relatorio-custos_.+\.pdf$/)
  expect(violations).toEqual([])
})
