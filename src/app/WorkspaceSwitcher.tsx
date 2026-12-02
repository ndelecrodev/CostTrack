import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { STORAGE_KEYS } from '@/config'
import { plural } from '@/lib/plural'
import { Icon } from '@/components/Icon'
import { Picture } from '@/components/Picture'
import { useModal } from '@/components/useModal'
import { workspaceColor, workspaceInitials } from '@/features/workspaces/avatar'
import { useWorkspace, type WorkspaceSummary } from '@/features/workspaces/WorkspaceContext'
import { ICON_PATHS, ROLE_LABEL } from './nav'
import s from './Shell.module.css'

const SWAP_ICON = 'M7 15l5 5 5-5 M7 9l5-5 5 5'

function Avatar({ ws, size }: { ws: WorkspaceSummary; size?: 'sm' | 'lg' }) {
  const cls = [s.avatar, size === 'sm' && s.avatarSm, size === 'lg' && s.avatarLg]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={cls} style={{ background: workspaceColor(ws.id) }} aria-hidden="true">
      <Picture path={ws.logoPath} initials={workspaceInitials(ws.name)} />
    </span>
  )
}

function useSelectWorkspace() {
  const qc = useQueryClient()
  return (id: string) => {
    try {
      localStorage.setItem(STORAGE_KEYS.workspace, id)
    } catch {
      /* ignore: remembering the last workspace is optional */
    }
    qc.removeQueries()
  }
}

interface ListProps {
  onDone: () => void
  mobile?: boolean
}

function WorkspaceList({ onDone, mobile }: ListProps) {
  const { workspaces, current } = useWorkspace()
  const select = useSelectWorkspace()
  const linkCls = mobile ? s.sheetItem : s.popLink
  return (
    <>
      {workspaces
        .filter((w) => !w.archived || w.id === current.id)
        .map((w) => {
          const isCurrent = w.id === current.id
          return (
            <Link
              key={w.id}
              to={`/e/${w.id}`}
              aria-current={isCurrent ? 'true' : undefined}
              className={`${s.wsOption} ${isCurrent ? s.wsOptionCurrent : ''}`}
              onClick={() => {
                select(w.id)
                onDone()
              }}
            >
              <Avatar ws={w} size={mobile ? 'lg' : undefined} />
              <span className={s.wsText}>
                <span className={s.wsName}>{w.name}</span>
                <span className={s.wsRole}>{ROLE_LABEL[w.role]}</span>
              </span>
              {w.pending > 0 && (
                <span
                  className={s.badge}
                  aria-label={`${w.pending} ${plural(w.pending, 'aprovação pendente', 'aprovações pendentes')}`}
                >
                  {w.pending}
                </span>
              )}
              {isCurrent && (
                <Check size={18} aria-label="Espaço atual" color="var(--primary-text)" />
              )}
            </Link>
          )
        })}
      <div className={s.sep} />
      <Link to="/portfolio" className={linkCls} onClick={onDone}>
        <Icon path={ICON_PATHS.portfolio} size={mobile ? 22 : 20} />
        Ver todos no Portfólio
      </Link>
      <Link to="/espacos" className={linkCls} onClick={onDone}>
        <Icon path={ICON_PATHS.espacos} size={mobile ? 22 : 20} />
        Gerenciar espaços
      </Link>
    </>
  )
}

/** Desktop: button + listbox popover below the brand. */
export function WorkspaceSwitcherDesktop() {
  const { current } = useWorkspace()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const popId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={s.switchWrap} ref={wrapRef}>
      <span className={s.eyebrowLabel}>Espaço de trabalho</span>
      <button
        type="button"
        className={s.switchBtn}
        aria-expanded={open}
        aria-controls={popId}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar ws={current} />
        <span className={`${s.wsText} ${s.rl}`}>
          <span className={s.wsName}>{current.name}</span>
          <span className={s.wsRole}>{ROLE_LABEL[current.role]}</span>
        </span>
        <Icon path={SWAP_ICON} size={18} />
      </button>
      {open && (
        <div id={popId} className={s.popover} role="group" aria-label="Espaços de trabalho">
          <span className={s.popTitle}>Trocar de espaço</span>
          <WorkspaceList onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

/** Mobile: pill in the top bar + bottom sheet. */
export function WorkspaceSwitcherMobile() {
  const { current } = useWorkspace()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const ref = useModal(open, close)
  return (
    <>
      <button
        type="button"
        className={s.pill}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Avatar ws={current} size="sm" />
        <span className={s.wsName} style={{ flex: 1 }}>
          <span className="sr-only">Espaço de trabalho: </span>
          {current.name}
        </span>
        <Icon path={SWAP_ICON} size={16} />
      </button>
      {open && (
        <div className={s.sheetOverlay}>
          <button
            type="button"
            className={s.sheetBackdrop}
            aria-label="Fechar seletor de espaço"
            onClick={close}
            tabIndex={-1}
          />
          <div
            ref={ref}
            className={s.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Espaços de trabalho"
          >
            <span className={s.grip} aria-hidden="true" />
            <span className={s.sheetTitle}>Trocar de espaço de trabalho</span>
            <WorkspaceList onDone={close} mobile />
          </div>
        </div>
      )}
    </>
  )
}
