import { deflateSync } from 'node:zlib'
import { expect, test } from '@playwright/test'
import { mockBackend } from './support/mock-api'

function crc32(buf: Buffer): number {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** A real solid-colour PNG (no extra dependency). */
function png(w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0x77)])
  const raw = Buffer.concat(Array.from({ length: h }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test.describe('logo and photo', () => {
  test.beforeEach(async ({ page }) => {
    await mockBackend(page)
  })

  test('a person can send a new photo from the profile', async ({ page }) => {
    const uploads: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/storage/v1/object/avatars/')) {
        uploads.push(r.url())
      }
    })
    await page.goto('/#/perfil')
    await page.locator('input[type="file"]').setInputFiles({
      name: 'eu.png',
      mimeType: 'image/png',
      buffer: png(120, 80),
    })
    await expect(page.getByText('Foto atualizada.')).toBeVisible()
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatch(/\/avatars\/users\/[0-9a-f-]{36}\/avatar-[a-z0-9]+\.(webp|png)$/)
  })

  test('an admin can send a workspace logo', async ({ page }) => {
    const uploads: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/storage/v1/object/avatars/')) {
        uploads.push(r.url())
      }
    })
    await page.goto('/#/e/aurora/configuracoes/espaco')
    await page.locator('input[type="file"]').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: png(200, 200),
    })
    await expect(page.getByText('Logo atualizada.')).toBeVisible()
    expect(uploads[0]).toMatch(/\/avatars\/workspaces\/aurora\/logo-[a-z0-9]+\.(webp|png)$/)
  })

  test('a fake image is refused before anything is sent', async ({ page }) => {
    let sent = 0
    page.on('request', (r) => {
      if (r.url().includes('/storage/v1/object/avatars/')) sent++
    })
    await page.goto('/#/perfil')
    await page.locator('input[type="file"]').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
    })
    await expect(page.getByRole('alert').filter({ hasText: 'PNG, JPG ou WebP' })).toBeVisible()
    expect(sent).toBe(0)
  })
})
