import { describe, expect, it } from 'vitest'
import { fileNameFromPath, isImagePath, sanitizeFileName, validateReceipt } from './receipt'

const file = (name: string, type: string, size = 1000) => ({ name, type, size })
const PATH_RE = /^[A-Za-z0-9._-]{1,120}$/

describe('validateReceipt', () => {
  it('accepts pdf, jpg and png up to 5 MB', () => {
    expect(validateReceipt(file('nf.pdf', 'application/pdf'))).toBeNull()
    expect(validateReceipt(file('foto.JPG', ''))).toBeNull()
    expect(validateReceipt(file('x.png', 'image/png', 5 * 1024 * 1024))).toBeNull()
  })

  it('rejects other types, empty and oversized files', () => {
    expect(validateReceipt(file('virus.exe', 'application/octet-stream'))).toMatch(
      /PDF, JPG ou PNG/,
    )
    expect(validateReceipt(file('doc.html', 'text/html'))).toMatch(/PDF, JPG ou PNG/)
    expect(validateReceipt(file('a.pdf', 'application/pdf', 0))).toMatch(/vazio/)
    expect(validateReceipt(file('a.pdf', 'application/pdf', 5 * 1024 * 1024 + 1))).toMatch(/5 MB/)
  })
})

describe('sanitizeFileName', () => {
  it('produces names accepted by the storage path rule', () => {
    for (const n of [
      'Nota Fiscal — Novembro (2026).pdf',
      '../../etc/passwd',
      'çãõ ÁÉÍ.png',
      '.hidden.jpg',
      '   .pdf',
      'a'.repeat(300) + '.pdf',
      '日本語.pdf',
    ]) {
      const out = sanitizeFileName(n)
      expect(out).toMatch(PATH_RE)
      expect(out.startsWith('.')).toBe(false)
      expect(out).not.toContain('..')
    }
  })

  it('keeps the extension and strips accents', () => {
    expect(sanitizeFileName('Nota Fiscal — Novembro.pdf')).toBe('Nota-Fiscal-Novembro.pdf')
    expect(sanitizeFileName('çãõ.png')).toBe('cao.png')
    expect(sanitizeFileName('a'.repeat(300) + '.pdf').endsWith('.pdf')).toBe(true)
  })

  it('falls back to a default name', () => {
    expect(sanitizeFileName('日本語.pdf')).toBe('comprovante.pdf')
  })
})

describe('path helpers', () => {
  it('detects images and extracts the file name', () => {
    expect(isImagePath('a/b/c.PNG')).toBe(true)
    expect(isImagePath('a/b/c.pdf')).toBe(false)
    expect(fileNameFromPath('ws/exp/nf.pdf')).toBe('nf.pdf')
  })
})
