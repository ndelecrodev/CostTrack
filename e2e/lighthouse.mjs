// Lighthouse audit of the built app against the same fake backend used by the e2e tests.
// Usage: npm run build (with the VITE_* values from playwright.config.ts) && npm run preview, then
//        node e2e/lighthouse.mjs
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { mockBackend } from './support/mock-api.ts'
import lighthouse, { desktopConfig } from 'lighthouse'

const BASE = process.env.AUDIT_URL ?? 'http://localhost:4173'
const PORT = 9333
const MIN = 95

const PAGES = [
  { name: 'login', hash: '#/entrar', signedIn: false },
  { name: 'visão geral', hash: '#/e/aurora', signedIn: true },
  { name: 'lançamentos', hash: '#/e/aurora/lancamentos', signedIn: true },
]

let failed = false
for (const form of ['mobile', 'desktop']) {
  for (const p of PAGES) {
    // Lighthouse opens its own tab in the browser's default context, so use a persistent
    // context: the fake backend and the stored session then apply to that tab too.
    const dir = mkdtempSync(join(tmpdir(), 'lh-'))
    const context = await chromium.launchPersistentContext(dir, {
      channel: 'chrome',
      args: [`--remote-debugging-port=${PORT}`],
    })
    await mockBackend(context, { signedIn: p.signedIn })
    const page = context.pages()[0] ?? (await context.newPage())
    await page.goto(`${BASE}/${p.hash}`)
    await page.waitForLoadState('networkidle')
    const result = await lighthouse(
      `${BASE}/${p.hash}`,
      {
        port: PORT,
        output: 'json',
        logLevel: 'error',
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
        disableStorageReset: true,
      },
      form === 'desktop' ? desktopConfig : undefined,
    )
    const scores = Object.fromEntries(
      Object.entries(result.lhr.categories).map(([k, v]) => [k, Math.round((v.score ?? 0) * 100)]),
    )
    if (process.env.AUDIT_SHOTS) {
      const d = result.lhr.audits['final-screenshot']?.details
      if (d && 'data' in d)
        writeFileSync(
          `${process.env.AUDIT_SHOTS}/lh-${form}-${p.hash.replace(/\W+/g, '_')}.jpg`,
          Buffer.from(String(d.data).split(',')[1] ?? '', 'base64'),
        )
    }
    const low = Object.entries(scores).filter(([, v]) => v < MIN)
    if (low.length) failed = true
    console.log(
      `${form.padEnd(8)} ${p.name.padEnd(12)}`,
      JSON.stringify(scores),
      `cpu=${Math.round(result.lhr.environment.benchmarkIndex)}`,
    )
    for (const [id, audit] of Object.entries(result.lhr.audits)) {
      if (
        low.length &&
        audit.score !== null &&
        audit.score < 0.9 &&
        audit.scoreDisplayMode !== 'informative'
      ) {
        console.log(`   - ${id}: ${audit.title}`)
        if (process.env.AUDIT_DEBUG && audit.details?.items) {
          for (const it of audit.details.items.slice(0, 4))
            console.log(
              '       ',
              JSON.stringify(it.node?.selector ?? it.node?.snippet ?? it).slice(0, 200),
            )
        }
      }
    }
    await context.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
process.exit(failed ? 1 : 0)
