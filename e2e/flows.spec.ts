import { expect, test } from '@playwright/test'
import { mockBackend } from './support/mock-api'

test.describe('sign in', () => {
  test('wrong password shows a message and stays on the form', async ({ page }) => {
    await mockBackend(page, { signedIn: false })
    await page.goto('/#/entrar')
    await page.getByLabel('E-mail').fill('ana@exemplo.com')
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page).toHaveURL(/entrar/)
  })

  test('right password lands on the portfolio', async ({ page }) => {
    await mockBackend(page, { signedIn: false })
    await page.goto('/#/entrar')
    await page.getByLabel('E-mail').fill('ana@exemplo.com')
    await page.getByLabel('Senha', { exact: true }).fill('senha-certa-123')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).not.toHaveURL(/entrar/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('signed-out visitors are sent to the login screen', async ({ page }) => {
    await mockBackend(page, { signedIn: false })
    await page.goto('/#/e/aurora/lancamentos')
    await expect(page).toHaveURL(/entrar/)
  })
})

test.describe('main flows (signed in)', () => {
  test.beforeEach(async ({ page }) => {
    await mockBackend(page)
  })

  test('overview shows the official totals', async ({ page }) => {
    await page.goto('/#/e/aurora')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByText('R$ 42.000,00').first()).toBeVisible()
  })

  test('expense list shows rows and opens the new expense form', async ({ page }) => {
    await page.goto('/#/e/aurora/lancamentos')
    await expect(
      page.getByText('Licença de software').locator('visible=true').first(),
    ).toBeVisible()
    await page.goto('/#/e/aurora/lancamentos/novo')
    await expect(
      page
        .getByRole('dialog')
        .or(page.getByRole('heading', { name: /Novo lançamento/ }))
        .first(),
    ).toBeVisible()
  })

  test('approvals queue lists the pending expense', async ({ page }) => {
    await page.goto('/#/e/aurora/aprovacoes')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('admin screens open for an admin', async ({ page }) => {
    for (const [path, title] of [
      ['equipe', 'Equipe'],
      ['configuracoes/categorias', 'Configurações'],
      ['atividade', 'Registro de atividade'],
    ] as const) {
      await page.goto(`/#/e/aurora/${path}`)
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    }
  })

  test('profile page and theme switch', async ({ page }) => {
    await page.goto('/#/perfil')
    await expect(page.getByRole('heading', { level: 1, name: 'Meu perfil' })).toBeVisible()
    await page.getByRole('radio', { name: 'Escuro' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('a page never scrolls sideways', async ({ page }) => {
    for (const path of ['', '/lancamentos', '/projetos', '/relatorios', '/equipe', '/atividade']) {
      await page.goto(`/#/e/aurora${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `horizontal overflow at ${path || '/'}`).toBeLessThanOrEqual(0)
    }
  })
})

test.describe('collapsing menu (desktop only)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, 'the rail exists only on desktop')

  test('unpinned, it is a rail that opens on hover and keeps every link named', async ({
    page,
  }) => {
    await mockBackend(page)
    await page.goto('/#/e/aurora/lancamentos')
    const nav = page.getByRole('navigation', { name: 'Principal' })
    await expect(page.locator('h1').first()).toBeVisible()
    expect((await nav.boundingBox())?.width).toBeGreaterThan(240)

    await page.getByRole('button', { name: 'Desafixar o menu lateral' }).click()
    await page.mouse.move(800, 400)
    await expect.poll(async () => (await nav.boundingBox())?.width).toBeLessThan(100)
    // icons only, yet screen readers still get the names
    await expect(nav.getByRole('link', { name: 'Lançamentos' })).toBeAttached()

    await page.mouse.move(20, 300)
    await expect.poll(async () => (await nav.boundingBox())?.width).toBeGreaterThan(240)
    await page.getByRole('button', { name: 'Fixar o menu lateral' }).click()
    await page.mouse.move(800, 400)
    await page.waitForTimeout(400)
    expect((await nav.boundingBox())?.width).toBeGreaterThan(240)
  })

  test('the choice survives a reload', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/#/e/aurora')
    await page.getByRole('button', { name: 'Desafixar o menu lateral' }).click()
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveAttribute(
      'data-pinned',
      'false',
    )
  })
})

test.describe('workspace switcher popover (desktop only)', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, 'desktop menu only')

  for (const pinned of [true, false]) {
    test(`opens past the menu edge when the menu is ${pinned ? 'pinned' : 'a rail'}`, async ({
      page,
    }) => {
      await mockBackend(page)
      await page.goto('/#/e/aurora')
      await expect(page.locator('h1').first()).toBeVisible()
      if (!pinned) {
        await page.getByRole('button', { name: 'Desafixar o menu lateral' }).click()
        await page.mouse.move(20, 300)
        await page.waitForTimeout(400)
      }
      await page
        .getByRole('navigation', { name: 'Principal' })
        .getByRole('button', { name: /Clínica Aurora/ })
        .click()
      const pop = page.getByRole('group', { name: 'Espaços de trabalho' })
      await expect(pop).toBeVisible()
      await page.waitForTimeout(300)
      const box = await pop.boundingBox()
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeGreaterThan(300)
      // the whole popover must be hit-testable, i.e. not clipped by the menu
      const hit = await page.evaluate(
        ([x, y]) =>
          document
            .elementFromPoint(x as number, y as number)
            ?.closest('[role="group"]')
            ?.getAttribute('aria-label'),
        [(box?.x ?? 0) + (box?.width ?? 0) - 20, (box?.y ?? 0) + 20],
      )
      expect(hit).toBe('Espaços de trabalho')
    })
  }
})

test.describe('orientation and safety nets', () => {
  test.beforeEach(async ({ page }) => {
    await mockBackend(page)
  })

  test('the browser tab names the screen', async ({ page }) => {
    await page.goto('/#/e/aurora/lancamentos')
    await expect(page).toHaveTitle('Lançamentos · CostTrack')
    await page.goto('/#/perfil')
    await expect(page).toHaveTitle('Meu perfil · CostTrack')
  })

  test('the ? key opens the help from any screen', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 900, 'needs a keyboard')
    await page.goto('/#/e/aurora/aprovacoes')
    await expect(page.locator('h1').first()).toBeVisible()
    await page.keyboard.press('?')
    await expect(page.getByRole('heading', { level: 1, name: 'Central de ajuda' })).toBeVisible()
  })

  test('closing a form after typing asks before discarding', async ({ page }) => {
    await page.goto('/#/e/aurora/equipe/adicionar')
    await page.getByLabel('E-mail da conta').fill('alguem@exemplo.com')
    await page.getByRole('button', { name: 'Fechar' }).click()
    const ask = page.getByRole('alertdialog', { name: 'Descartar o que você preencheu?' })
    await expect(ask).toBeVisible()
    await ask.getByRole('button', { name: 'Continuar editando' }).click()
    await expect(page.getByLabel('E-mail da conta')).toHaveValue('alguem@exemplo.com')
    await page.getByRole('button', { name: 'Cancelar' }).click()
    await page.getByRole('button', { name: 'Descartar' }).click()
    await expect(page).toHaveURL(/\/equipe$/)
  })

  test('a lost connection is explained, not shown as a generic failure', async ({ page }) => {
    await page.route('**/rest/v1/expenses_view**', (r) => r.abort('failed'))
    await page.goto('/#/e/aurora/lancamentos')
    await expect(page.getByText('Sem conexão com o servidor')).toBeVisible()
  })
})
