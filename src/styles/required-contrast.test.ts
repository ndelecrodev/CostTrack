// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0)
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}

describe('required marker colour', () => {
  it('stays readable (WCAG AA) on the surface of each theme', () => {
    const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
    const found = [...css.matchAll(/--required:\s*(#[0-9a-f]{6})/gi)].map((m) => m[1] ?? '')
    expect(found).toHaveLength(2)
    expect(contrast(found[0] ?? '', '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(found[1] ?? '', '#121a2b')).toBeGreaterThanOrEqual(4.5)
  })
})
