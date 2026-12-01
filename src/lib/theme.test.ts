import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, readTheme, setTheme } from './theme'

describe('theme', () => {
  beforeEach(() => {
    document.documentElement.removeAttribute('data-theme')
  })

  it('defaults to system', () => {
    expect(readTheme()).toBe('system')
  })

  it('persists and applies dark', () => {
    setTheme('dark')
    expect(localStorage.getItem('costtrack-theme')).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('persists and applies light', () => {
    setTheme('light')
    expect(readTheme()).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('ignores invalid stored values', () => {
    localStorage.setItem('costtrack-theme', 'neon')
    expect(readTheme()).toBe('system')
    applyTheme('system')
    expect(['light', 'dark']).toContain(document.documentElement.getAttribute('data-theme'))
  })
})
