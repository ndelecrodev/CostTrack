import type { ReactNode } from 'react'
import s from './ui.module.css'

interface TableProps {
  caption: string
  children: ReactNode
}

/** Scrollable table container. Pass <thead>/<tbody> as children. */
export function Table({ caption, children }: TableProps) {
  return (
    <div className={s.tableWrap} tabIndex={0} role="region" aria-label={caption}>
      <table className={s.table}>
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  )
}
