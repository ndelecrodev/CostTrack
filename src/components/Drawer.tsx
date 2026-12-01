import { useId, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './Button'
import { useModal } from './useModal'
import s from './ui.module.css'

interface DrawerProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

/** Side panel for forms (full screen on mobile). */
export function Drawer({ open, title, onClose, children }: DrawerProps) {
  const containerRef = useModal(open, onClose)
  const titleId = useId()
  if (!open) return null
  return (
    <div className={s.drawerOverlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={containerRef}
        className={s.drawer}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={s.drawerHead}>
          <h2 id={titleId} className={s.dialogTitle}>
            {title}
          </h2>
          <IconButton label="Fechar" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>
        <div className={s.drawerBody}>{children}</div>
      </div>
    </div>
  )
}
