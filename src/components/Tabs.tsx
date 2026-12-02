import { useEffect, useRef, type KeyboardEvent } from 'react'
import s from './ui.module.css'

export interface TabItem {
  id: string
  label: string
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  label: string
  idPrefix?: string
}

export function Tabs({ items, value, onChange, label, idPrefix = 'tab' }: TabsProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  // On a narrow screen the row scrolls: keep the selected tab visible.
  useEffect(() => {
    refs.current[value]?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [value])

  const onKeyDown = (e: KeyboardEvent) => {
    const i = items.findIndex((t) => t.id === value)
    const n = items.length
    const moves: Record<string, number> = {
      ArrowRight: (i + 1) % n,
      ArrowLeft: (i - 1 + n) % n,
      Home: 0,
      End: n - 1,
    }
    const next = moves[e.key]
    if (next === undefined) return
    e.preventDefault()
    const target = items[next]
    if (target) {
      onChange(target.id)
      refs.current[target.id]?.focus()
    }
  }

  return (
    <div role="tablist" aria-label={label} className={s.tabs} onKeyDown={onKeyDown}>
      {items.map((t) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[t.id] = el
          }}
          type="button"
          role="tab"
          id={`${idPrefix}-${t.id}`}
          aria-selected={t.id === value}
          aria-controls={`${idPrefix}-panel-${t.id}`}
          tabIndex={t.id === value ? 0 : -1}
          className={s.tab}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
