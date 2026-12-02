import { describe, expect, it, vi } from 'vitest'
import {
  IMAGE_PATH,
  detectImageType,
  isImagePath,
  newImageFileName,
  prepareImage,
  publicImageUrl,
  squareCrop,
} from './images'

const ID = '3b1f6c2e-9a41-4d0e-8c11-0a5e6f7d8b90'

vi.mock('./env', () => ({
  readEnv: () => ({
    VITE_SUPABASE_URL: 'https://abcd.supabase.co/rest/v1/',
    VITE_SUPABASE_ANON_KEY: 'k'.repeat(30),
  }),
}))

describe('image paths', () => {
  it('accepts only our own folders and plain file names', () => {
    expect(isImagePath(`workspaces/${ID}/logo-1a2b.webp`)).toBe(true)
    expect(isImagePath(`users/${ID}/avatar-1a2b.png`)).toBe(true)
  })

  it.each([
    null,
    undefined,
    '',
    `receipts/${ID}/x.png`,
    `workspaces/${ID}/../x.png`,
    `workspaces/${ID}/a/b.png`,
    `workspaces/not-a-uuid/x.png`,
    `workspaces/${ID}/x.png?x=1`,
    `workspaces/${ID}/<img>.png`,
    `javascript:alert(1)`,
    `https://evil.example/x.png`,
    `workspaces/${ID}/${'a'.repeat(90)}.png`,
  ])('rejects %j', (p) => {
    expect(isImagePath(p)).toBe(false)
    expect(publicImageUrl(p as string | null)).toBeNull()
  })

  it('builds the public address from the project origin only', () => {
    expect(publicImageUrl(`users/${ID}/avatar-1.webp`)).toBe(
      `https://abcd.supabase.co/storage/v1/object/public/avatars/users/${ID}/avatar-1.webp`,
    )
  })

  it('names new files so they match the path rule', () => {
    const name = newImageFileName('logo', 'webp')
    expect(IMAGE_PATH.test(`workspaces/${ID}/${name}`)).toBe(true)
    expect(newImageFileName('logo', 'webp')).not.toBe(name)
  })
})

describe('detectImageType', () => {
  it('reads the real type from the first bytes', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
    const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])
    expect(detectImageType(png)).toBe('png')
    expect(detectImageType(jpg)).toBe('jpeg')
    expect(detectImageType(webp)).toBe('webp')
  })

  it('refuses svg, html, gif and anything else renamed as an image', () => {
    const enc = (s: string) => new TextEncoder().encode(s.padEnd(16, ' '))
    expect(detectImageType(enc('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(detectImageType(enc('<html><script>'))).toBeNull()
    expect(detectImageType(enc('GIF89a'))).toBeNull()
    expect(detectImageType(new Uint8Array(0))).toBeNull()
  })
})

describe('squareCrop', () => {
  it('centres the square', () => {
    expect(squareCrop(400, 200)).toEqual({ sx: 100, sy: 0, side: 200 })
    expect(squareCrop(200, 400)).toEqual({ sx: 0, sy: 100, side: 200 })
    expect(squareCrop(300, 300)).toEqual({ sx: 0, sy: 0, side: 300 })
  })
})

describe('prepareImage', () => {
  it('rejects an empty file, a huge one and a fake image before decoding', async () => {
    await expect(prepareImage(new File([], 'a.png'))).rejects.toThrow(/vazio/)
    const big = new File([new Uint8Array(9 * 1024 * 1024)], 'a.png', { type: 'image/png' })
    await expect(prepareImage(big)).rejects.toThrow(/8 MB/)
    const fake = new File(['<svg onload="alert(1)"></svg>'], 'logo.png', { type: 'image/png' })
    await expect(prepareImage(fake)).rejects.toThrow(/PNG, JPG ou WebP/)
  })
})
