import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import s from './ui.module.css'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'md' | 'lg'
  block?: boolean
  loading?: boolean
  children: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    block,
    loading,
    disabled,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  const cls = [s.btn, s[variant], size === 'lg' && s.lg, block && s.block, className]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading}
    >
      {loading && <span className={s.spinner} aria-hidden="true" />}
      {children}
    </button>
  )
})

export function IconButton({
  label,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" {...rest} className={s.iconBtn} aria-label={label} title={label}>
      {children}
    </button>
  )
}
