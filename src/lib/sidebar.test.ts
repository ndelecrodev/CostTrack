import { afterEach, describe, expect, it } from 'vitest'
import { readPinned, setPinned } from './sidebar'

afterEach(() => localStorage.clear())

describe('sidebar pin preference', () => {
  it('is pinned by default', () => {
    expect(readPinned()).toBe(true)
  })

  it('remembers an unpinned menu and a pinned one', () => {
    setPinned(false)
    expect(readPinned()).toBe(false)
    expect(localStorage.getItem('costtrack-sidebar')).toBe('0')
    setPinned(true)
    expect(readPinned()).toBe(true)
  })
})
