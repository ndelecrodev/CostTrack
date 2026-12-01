import type { ReactNode } from 'react'
import s from './ui.module.css'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  text: string
  action?: ReactNode
}

export function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  return (
    <div className={s.empty}>
      <span className={s.emptyIcon} aria-hidden="true">
        {icon}
      </span>
      <h2 className={s.emptyTitle}>{title}</h2>
      <p className={s.emptyText}>{text}</p>
      {action}
    </div>
  )
}
