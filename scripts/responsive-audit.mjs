// Walks every screen at several screen sizes against the fake backend and reports layout problems:
// sideways scrolling, tap targets that are too small, controls glued to each other, tiny text.
// Also saves a screenshot of each screen and size.
//
//   npm run build   (with the VITE_* values from playwright.config.ts) then   npm run preview
//   node scripts/responsive-audit.mjs <folder for screenshots> [--stress]
//
// --stress swaps names for very long ones, like a real company would have.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { mockBackend } from '../e2e/support/mock-api.ts'

const BASE = process.env.AUDIT_URL ?? 'http://localhost:4173'
const OUT = process.argv[2] ?? 'responsive-shots'
const STRESS = process.argv.includes('--stress')
const ONLY = process.env.AUDIT_ONLY ? process.env.AUDIT_ONLY.split(',') : null
const WIDTHS = process.env.AUDIT_WIDTHS ? process.env.AUDIT_WIDTHS.split(',').map(Number) : null
mkdirSync(OUT, { recursive: true })

const SIZES = [
  { name: 'phone-320', width: 320, height: 640, touch: true },
  { name: 'phone-390', width: 390, height: 844, touch: true },
  { name: 'tablet-768', width: 768, height: 1024, touch: true },
  { name: 'laptop-1024', width: 1024, height: 768, touch: false },
  { name: 'desktop-1440', width: 1440, height: 900, touch: false },
]

const SCREENS = [
  ['login', '#/entrar', false],
  ['recuperar', '#/recuperar', false],
  ['portfolio', '#/portfolio'],
  ['espacos', '#/espacos'],
  ['espacos-novo', '#/espacos/novo'],
  ['perfil', '#/perfil'],
  ['visao-geral', '#/e/aurora'],
  ['lancamentos', '#/e/aurora/lancamentos'],
  ['lancamento-novo', '#/e/aurora/lancamentos/novo'],
  ['aprovacoes', '#/e/aurora/aprovacoes'],
  ['projetos', '#/e/aurora/projetos'],
  ['projeto-novo', '#/e/aurora/projetos/novo'],
  ['projeto-detalhe', '#/e/aurora/projetos/p1'],
  ['relatorios', '#/e/aurora/relatorios'],
  ['equipe', '#/e/aurora/equipe'],
  ['equipe-adicionar', '#/e/aurora/equipe/adicionar'],
  ['config-categorias', '#/e/aurora/configuracoes/categorias'],
  ['config-fornecedores', '#/e/aurora/configuracoes/fornecedores'],
  ['config-preferencias', '#/e/aurora/configuracoes/preferencias'],
  ['config-espaco', '#/e/aurora/configuracoes/espaco'],
  ['atividade', '#/e/aurora/atividade'],
]

const LONG = {
  'Clínica Aurora': 'Clínica Aurora de Saúde Integrada e Diagnóstico por Imagem Ltda',
  'Servidor em nuvem':
    'Contratação de servidores em nuvem para o ambiente de produção e homologação',
  'Plataforma web': 'Plataforma web de atendimento ao cliente e agendamento online',
  'Ana Souza': 'Ana Beatriz de Souza Albuquerque Lima',
  Vercel: 'Vercel Inc. (hospedagem e implantação contínua)',
  Infraestrutura: 'Infraestrutura e serviços de nuvem',
}

/** Runs inside the page: returns what looks wrong at this size. */
function inspect(touch) {
  const vw = window.innerWidth
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    return (
      r.width > 0 &&
      r.height > 0 &&
      cs.visibility !== 'hidden' &&
      cs.display !== 'none' &&
      cs.opacity !== '0'
    )
  }
  const label = (el) =>
    (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.tagName)
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 40)
  const interactive = [
    ...document.querySelectorAll(
      'a[href], button, select, input:not([type=hidden]):not(.sr-only), [role=tab], [role=switch], [role=radio], [role=checkbox]',
    ),
  ].filter((el) => visible(el) && !el.closest('.sr-only') && !el.classList.contains('sr-only'))

  const issues = []
  const doc = document.documentElement
  if (doc.scrollWidth > doc.clientWidth + 1) {
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => {
        if (!visible(el) || el.getBoundingClientRect().right <= vw + 1) return false
        // fine when a parent scrolls sideways on purpose (tables, tabs)
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX
          if (o !== 'visible' && p.scrollWidth > p.clientWidth + 1) return false
        }
        return true
      })
      .slice(0, 3)
      .map(
        (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${label(el)}"`,
      )
    issues.push({
      kind: 'sideways-scroll',
      detail: `page is ${doc.scrollWidth}px wide in ${vw}px: ${wide.join(' | ')}`,
    })
  }

  const min = touch ? 40 : 28
  for (const el of interactive) {
    const r = el.getBoundingClientRect()
    const inText =
      el.tagName === 'A' &&
      el.closest('p, li, span[class*="note"], div[role="note"], label, caption')
    if (inText) continue
    if (el.type === 'checkbox' || el.type === 'radio') continue
    if (r.height < min || r.width < min) {
      issues.push({
        kind: 'small-target',
        detail: `${Math.round(r.width)}x${Math.round(r.height)} "${label(el)}"`,
      })
    }
  }

  const rects = interactive.map((el) => ({ el, r: el.getBoundingClientRect() }))
  const seen = new Set()
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i]
      const b = rects[j]
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      const dx = Math.max(a.r.left - b.r.right, b.r.left - a.r.right)
      const dy = Math.max(a.r.top - b.r.bottom, b.r.top - a.r.bottom)
      const overlap = dx < 0 && dy < 0
      const sideBySide = dy < 0 && dx >= 0 && dx < 6
      const stacked = dx < 0 && dy >= 0 && dy < 4
      if (overlap || sideBySide || stacked) {
        const key = `${label(a.el)}|${label(b.el)}`
        if (seen.has(key)) continue
        seen.add(key)
        issues.push({
          kind: overlap ? 'overlap' : sideBySide ? 'glued-side' : 'glued-stacked',
          detail: `"${label(a.el)}" and "${label(b.el)}" (${Math.round(Math.max(dx, dy))}px apart)`,
        })
      }
    }
  }

  const tiny = [...document.querySelectorAll('body *')]
    .filter(
      (el) =>
        visible(el) &&
        el.childNodes.length &&
        [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
    )
    .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12 && !el.closest('svg'))
    .slice(0, 3)
  for (const el of tiny)
    issues.push({ kind: 'tiny-text', detail: `${getComputedStyle(el).fontSize} "${label(el)}"` })

  const clipped = [...document.querySelectorAll('body *')]
    .filter(
      (el) =>
        visible(el) &&
        el.scrollWidth > el.clientWidth + 2 &&
        ['hidden', 'clip'].includes(getComputedStyle(el).overflowX) &&
        getComputedStyle(el).textOverflow !== 'ellipsis' &&
        el.tagName !== 'BODY' &&
        el.children.length === 0,
    )
    .slice(0, 3)
  for (const el of clipped) issues.push({ kind: 'clipped-text', detail: `"${label(el)}"` })
  return issues
}

const report = {}
const browser = await chromium.launch({ channel: 'chrome' })
for (const size of SIZES.filter((z) => !WIDTHS || WIDTHS.includes(z.width))) {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    hasTouch: size.touch,
  })
  for (const [name, hash, signedIn = true] of SCREENS.filter(([n]) => !ONLY || ONLY.includes(n))) {
    const page = await context.newPage()
    await mockBackend(page, { signedIn })
    await page.goto(`${BASE}/${hash}`)
    try {
      await page.locator('h1, h2').first().waitFor({ timeout: 8000 })
    } catch {
      /* report whatever is there */
    }
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(250)
    if (STRESS) {
      await page.evaluate((map) => {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          for (const [k, v] of Object.entries(map))
            if (n.textContent.includes(k)) n.textContent = n.textContent.replaceAll(k, v)
        }
      }, LONG)
    }
    const issues = await page.evaluate(inspect, size.touch)
    report[`${size.name} ${name}`] = issues
    await page.screenshot({ path: join(OUT, `${size.name}__${name}.png`), fullPage: true })
    await page.close()
  }
  await context.close()
}
await browser.close()

writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2))
const total = Object.values(report).reduce((n, v) => n + v.length, 0)
const byKind = {}
for (const v of Object.values(report)) for (const i of v) byKind[i.kind] = (byKind[i.kind] ?? 0) + 1
console.log(`${total} findings`, JSON.stringify(byKind))
