import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { X } from 'lucide-react'
import { IconButton } from './Button'
import { Dialog } from './Dialog'
import { useModal } from './useModal'
import s from './ui.module.css'

interface DrawerProps {
  open: boolean
  title: string
  onClose: () => void
  /** The content, or a function that receives the guarded close (for a "Cancelar" button). */
  children: ReactNode | ((close: () => void) => ReactNode)
  /** Ask before closing when the person already typed or chose something here. */
  confirmDiscard?: boolean
}

const CloseContext = createContext<(() => void) | null>(null)

/** Close function for buttons inside a drawer (e.g. "Cancelar"): it asks first when there are edits. */
export function useDrawerClose(fallback: () => void): () => void {
  return useContext(CloseContext) ?? fallback
}

/** Side panel for forms (full screen on mobile). */
export function Drawer({ open, title, onClose, children, confirmDiscard = false }: DrawerProps) {
  const [dirty, setDirty] = useState(false)
  const [asking, setAsking] = useState(false)

  const requestClose = useCallback(() => {
    if (asking) return
    if (confirmDiscard && dirty) {
      setAsking(true)
      return
    }
    onClose()
  }, [asking, confirmDiscard, dirty, onClose])

  const stopAsking = () => setAsking(false)

  const containerRef = useModal(open, requestClose)
  const titleId = useId()
  const value = useMemo(() => requestClose, [requestClose])
  if (!open) return null
  return (
    <CloseContext.Provider value={value}>
      <div
        className={s.drawerOverlay}
        onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
      >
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
            <IconButton label="Fechar" onClick={requestClose}>
              <X size={20} aria-hidden="true" />
            </IconButton>
          </div>
          <div
            className={s.drawerBody}
            onInput={() => setDirty(true)}
            onChange={() => setDirty(true)}
          >
            {typeof children === 'function' ? children(requestClose) : children}
          </div>
        </div>
      </div>
      <Dialog
        open={asking}
        title="Descartar o que você preencheu?"
        onClose={stopAsking}
        onConfirm={() => {
          stopAsking()
          onClose()
        }}
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        danger
      >
        Se fechar agora, o que você digitou nesta tela será perdido.
      </Dialog>
    </CloseContext.Provider>
  )
}
