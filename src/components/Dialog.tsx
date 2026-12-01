import { useId, useRef, type ReactNode } from 'react'
import { Button } from './Button'
import { useModal } from './useModal'
import s from './ui.module.css'

interface DialogProps {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  onConfirm: () => void
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  loading?: boolean
}

/** Confirmation dialog. Initial focus goes to "Cancelar" to avoid accidental confirmation. */
export function Dialog({
  open,
  title,
  children,
  onClose,
  onConfirm,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger,
  loading,
}: DialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const containerRef = useModal(open, onClose, cancelRef)
  const titleId = useId()
  if (!open) return null
  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={containerRef}
        className={s.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className={s.dialogTitle}>
          {title}
        </h2>
        <div className={s.dialogBody}>{children}</div>
        <div className={s.dialogActions}>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
