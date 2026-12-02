import { Suspense, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut, Monitor, Moon, Pin, PinOff, Sun } from 'lucide-react'
import { PRODUCT_NAME, PRODUCT_TAGLINE } from '@/config'
import { BrandMark } from '@/components/BrandMark'
import { Icon } from '@/components/Icon'
import { Skeleton } from '@/components/Skeleton'
import { Picture } from '@/components/Picture'
import { useModal } from '@/components/useModal'
import { useAuth } from '@/features/auth/AuthProvider'
import { useTheme, type ThemePreference } from '@/lib/theme'
import { useSidebarPinned } from '@/lib/sidebar'
import { plural } from '@/lib/plural'
import { workspaceColor } from '@/features/workspaces/avatar'
import { useOptionalWorkspace, useWorkspace } from '@/features/workspaces/WorkspaceContext'
import { ICON_PATHS, ROLE_LABEL, mobileTabs, moreItems, sidebarItems, type NavKey } from './nav'
import { WorkspaceSwitcherDesktop, WorkspaceSwitcherMobile } from './WorkspaceSwitcher'
import { OfflineBanner } from './OfflineBanner'
import s from './Shell.module.css'

const THEME_ICON = { light: Sun, dark: Moon, system: Monitor } as const
const THEME_LABEL: Record<ThemePreference, string> = {
  light: 'Claro',
  dark: 'Escuro',
  system: 'Automático',
}

function pendingFor(key: NavKey, pending: number): number {
  return key === 'aprovacoes' ? pending : 0
}

function Sidebar({ pinned, onTogglePin }: { pinned: boolean; onTogglePin: () => void }) {
  const { user, current } = useWorkspace()
  const { signOut } = useAuth()
  const { theme, cycle } = useTheme()
  const ThemeIcon = THEME_ICON[theme]
  const items = sidebarItems(current.role, current.id, current.name)
  return (
    <nav className={s.sidebar} aria-label="Principal" data-pinned={pinned}>
      <div className={s.brandRow}>
        <Link to="/portfolio" className={s.brand}>
          <span className={s.brandMark}>
            <BrandMark />
          </span>
          <span className={`${s.brandText} ${s.rl}`}>
            <span className={s.brandName}>{PRODUCT_NAME}</span>
            <span className={s.brandSub}>{PRODUCT_TAGLINE}</span>
          </span>
        </Link>
        <button
          type="button"
          className={`${s.pinBtn} ${s.rh}`}
          aria-pressed={pinned}
          aria-label={pinned ? 'Desafixar o menu lateral' : 'Fixar o menu lateral'}
          title={pinned ? 'Desafixar: o menu recolhe quando o mouse sai' : 'Fixar o menu aberto'}
          onClick={onTogglePin}
        >
          {pinned ? <PinOff size={18} aria-hidden="true" /> : <Pin size={18} aria-hidden="true" />}
        </button>
      </div>

      <WorkspaceSwitcherDesktop />

      <div className={`${s.navList} ${s.navScroll}`}>
        {items.map((it) => {
          const n = pendingFor(it.key, current.pending)
          return (
            <div key={it.key} className={s.navList}>
              {it.head && <span className={`${s.navHead} ${s.rl}`}>{it.head}</span>}
              <NavLink to={it.to} end={it.key === 'dashboard'} className={s.navLink}>
                <Icon path={ICON_PATHS[it.key]} />
                <span className={`${s.navLabel} ${s.rl}`}>{it.label}</span>
                {n > 0 && (
                  <span
                    className={s.badge}
                    aria-label={`${n} ${plural(n, 'pendente', 'pendentes')}`}
                  >
                    {n}
                  </span>
                )}
              </NavLink>
            </div>
          )
        })}
      </div>

      <div className={s.sideFooter}>
        <div className={s.userRow}>
          <Link to="/perfil" className={s.userLink}>
            <span className={s.userAvatar} aria-hidden="true">
              <Picture path={user.avatarPath} initials={user.initials} />
            </span>
            <span className={`${s.userText} ${s.rl}`}>
              <span className={s.wsName}>{user.name}</span>
              <span className={s.wsRole}>
                {user.isOwner ? 'Proprietário' : ROLE_LABEL[current.role]}
              </span>
            </span>
          </Link>
          <button
            type="button"
            className={`${s.iconLink} ${s.rh}`}
            aria-label={`Tema: ${THEME_LABEL[theme]}. Trocar`}
            title={`Tema: ${THEME_LABEL[theme]}. Clique para trocar`}
            onClick={cycle}
          >
            <ThemeIcon size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${s.iconLink} ${s.rh}`}
            aria-label="Sair da conta"
            onClick={() => void signOut()}
          >
            <LogOut size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  )
}

function MobileChrome() {
  const { user, current } = useWorkspace()
  const { signOut } = useAuth()
  const [more, setMore] = useState(false)
  const location = useLocation()
  const closeMore = () => setMore(false)
  const sheetRef = useModal(more, closeMore)
  const tabs = mobileTabs(current.role, current.id)
  const extras = moreItems(current.role, current.id)
  const moreActive = extras.some((i) => location.pathname.startsWith(i.to) && i.to !== '/')

  return (
    <>
      <header className={s.mobileBar}>
        <Link
          to="/portfolio"
          className={s.mobileBrand}
          aria-label={`${PRODUCT_NAME}, ir para o portfólio`}
        >
          <BrandMark size={24} />
        </Link>
        <WorkspaceSwitcherMobile />
        <Link to="/perfil" className={s.iconLink}>
          <span className="sr-only">Meu perfil</span>
          <span
            className={s.userAvatar}
            style={{ width: 34, height: 34, flexBasis: 34, fontSize: 12 }}
          >
            <Picture path={user.avatarPath} initials={user.initials} />
          </span>
        </Link>
      </header>

      {more && (
        <div className={s.sheetOverlay} style={{ zIndex: 40 }}>
          <button
            type="button"
            className={s.sheetBackdrop}
            aria-label="Fechar menu"
            onClick={closeMore}
            tabIndex={-1}
          />
          <div
            ref={sheetRef}
            className={s.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Mais opções"
          >
            <span className={s.grip} aria-hidden="true" />
            {extras.map((i) => (
              <Link key={i.key} to={i.to} className={s.sheetItem} onClick={closeMore}>
                <Icon path={ICON_PATHS[i.key]} size={22} />
                {i.label}
              </Link>
            ))}
            <button
              type="button"
              className={`${s.sheetItem} ${s.sheetDanger}`}
              onClick={() => {
                closeMore()
                void signOut()
              }}
            >
              <Icon path={ICON_PATHS.sair} size={22} />
              Sair da conta
            </button>
          </div>
        </div>
      )}

      <nav className={s.mobileNav} aria-label="Principal">
        {tabs.map((t) => {
          const n = pendingFor(t.key, current.pending)
          return (
            <NavLink key={t.key} to={t.to} end={t.key === 'dashboard'} className={s.tab}>
              <Icon path={ICON_PATHS[t.key]} size={22} />
              <span>{t.label}</span>
              {n > 0 && (
                <span
                  className={s.tabBadge}
                  aria-label={`${n} ${plural(n, 'pendente', 'pendentes')}`}
                >
                  {n}
                </span>
              )}
            </NavLink>
          )
        })}
        <button
          type="button"
          className={s.tab}
          aria-expanded={more}
          aria-current={moreActive ? 'page' : undefined}
          onClick={() => setMore((v) => !v)}
        >
          <Icon path="M5 12h.01 M12 12h.01 M19 12h.01" size={22} strokeWidth={2.5} />
          <span>Mais</span>
        </button>
      </nav>
    </>
  )
}

/** HashRouter owns the URL hash, so the skip link focuses <main> instead of jumping to an anchor. */
function focusMain(e: MouseEvent<HTMLAnchorElement>) {
  e.preventDefault()
  document.getElementById('conteudo')?.focus()
}

/** Layout for every workspace-scoped screen. */
/** While a screen's code loads, the menu stays and the page shows the outline of what is coming. */
function PageLoading() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      aria-busy="true"
      style={{ display: 'grid', gap: 16 }}
    >
      <Skeleton width={220} height={28} />
      <Skeleton width="min(360px, 100%)" height={16} />
      <Skeleton height={110} />
      <Skeleton height={240} />
    </div>
  )
}

export function Shell() {
  const { pinned, toggle } = useSidebarPinned()
  return (
    <div className={s.root} data-pinned={pinned}>
      <a href="#conteudo" className={s.skip} onClick={focusMain}>
        Pular para o conteúdo
      </a>
      <Sidebar pinned={pinned} onTogglePin={toggle} />
      <MobileChrome />
      <main className={s.main} id="conteudo" tabIndex={-1}>
        <OfflineBanner />
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

interface PageHeaderProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  /** Plain-text eyebrow for platform screens (e.g. "Plataforma"); replaces the workspace name. */
  eyebrow?: string
}

/** Page title with the workspace eyebrow (always shows which workspace is open). */
export function PageHeader({ title, subtitle, actions, eyebrow }: PageHeaderProps) {
  const current = useOptionalWorkspace()?.current
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between' }}>
      <div className={s.pageHead}>
        {eyebrow ? (
          <span className={s.eyebrow}>{eyebrow}</span>
        ) : (
          current && (
            <span className={s.eyebrow}>
              <span
                className={s.eyebrowDot}
                style={{ background: workspaceColor(current.id) }}
                aria-hidden="true"
              />
              {current.name}
            </span>
          )
        )}
        <h1 className={s.title}>{title}</h1>
        {subtitle && <p className={s.subtitle}>{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}
