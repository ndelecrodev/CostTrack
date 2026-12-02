import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Picture } from './Picture'

vi.mock('@/lib/env', () => ({
  readEnv: () => ({
    VITE_SUPABASE_URL: 'https://abcd.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'k'.repeat(30),
  }),
}))

const ID = '3b1f6c2e-9a41-4d0e-8c11-0a5e6f7d8b90'

describe('Picture', () => {
  it('shows the stored image from the project storage', () => {
    const { container } = render(<Picture path={`users/${ID}/avatar-1.webp`} initials="AS" />)
    const img = container.querySelector('img')
    expect(img).toHaveAttribute(
      'src',
      `https://abcd.supabase.co/storage/v1/object/public/avatars/users/${ID}/avatar-1.webp`,
    )
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer')
  })

  it('falls back to the initials when there is no image or it fails to load', () => {
    const { container, rerender } = render(<Picture path={null} initials="AS" />)
    expect(screen.getByText('AS')).toBeInTheDocument()
    rerender(<Picture path={`users/${ID}/avatar-1.webp`} initials="AS" />)
    fireEvent.error(container.querySelector('img') as HTMLImageElement)
    expect(screen.getByText('AS')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('never turns a foreign or tampered path into an image address', () => {
    for (const bad of ['https://evil.example/x.png', '../x.png', `receipts/${ID}/x.png`]) {
      const { container, unmount } = render(<Picture path={bad} initials="XX" />)
      expect(container.querySelector('img')).toBeNull()
      expect(screen.getByText('XX')).toBeInTheDocument()
      unmount()
    }
  })
})
