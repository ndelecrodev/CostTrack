import { describe, expect, it } from 'vitest'
import type { Profile, Space } from './api'
import { homePath, pickWorkspace, resolveGate } from './gate'

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'u1',
  email: 'a@b.com',
  full_name: 'Ana',
  is_owner: false,
  active: true,
  blocked: false,
  ...over,
})

const space = (id: string, over: Partial<Space> = {}): Space => ({
  id,
  name: id,
  description: null,
  archived: false,
  role: 'admin',
  ...over,
})

describe('resolveGate', () => {
  it('lets members through', () => {
    expect(resolveGate(profile(), [space('a')])).toBe('ok')
  })

  it('blocked accounts never see data, even with spaces', () => {
    expect(resolveGate(profile({ blocked: true }), [space('a')])).toBe('blocked')
  })

  it('owner without a space creates the first one', () => {
    expect(resolveGate(profile({ is_owner: true }), [])).toBe('owner-first')
  })

  it('a regular account without a space waits to be added', () => {
    expect(resolveGate(profile(), [])).toBe('no-space')
    expect(resolveGate(profile({ active: false }), [space('a')])).toBe('no-space')
  })
})

describe('homePath and pickWorkspace', () => {
  const spaces = [space('a'), space('b'), space('c', { archived: true })]

  it('opens the last used workspace when still valid', () => {
    expect(homePath(spaces, 'b')).toBe('/e/b')
  })

  it('ignores a last workspace that is archived or unknown', () => {
    expect(homePath(spaces, 'c')).toBe('/portfolio')
    expect(homePath(spaces, 'zzz')).toBe('/portfolio')
  })

  it('opens the only workspace directly', () => {
    expect(homePath([space('a'), space('x', { archived: true })], null)).toBe('/e/a')
  })

  it('falls back to the first open workspace for platform screens', () => {
    expect(pickWorkspace(spaces, 'zzz')?.id).toBe('a')
    expect(pickWorkspace([space('x', { archived: true })], null)?.id).toBe('x')
  })
})
