import { useState, type MouseEvent, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { PRODUCT_NAME, PRODUCT_TAGLINE } from '@/config'
import { BrandMark } from '@/components/BrandMark'
import { Icon } from '@/components/Icon'
import { useModal } from '@/components/useModal'
import { useAuth } from '@/features/auth/AuthProvider'
import { THEME_CYCLE, useTheme, type ThemePreference } from '@/lib/theme'
import { workspaceColor } from '@/features/workspaces/avatar'
import { useOptionalWorkspace, useWorkspace } from '@/features/workspaces/WorkspaceContext'
import { ICON_PATHS, ROLE_LABEL, mobileTabs, moreItems, sidebarItems, type NavKey } from './nav'
import { WorkspaceSwitcherDesktop, WorkspaceSwitcherMobile } from './WorkspaceSwitcher'
import { OfflineBanner } from './OfflineBanner'
import s from './Shell.module.css'

const THEME_META: Record<ThemePreference, { label: string; icon: string }> = {
  light: {
    label: 'Claro',
    icon: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10 M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
  },
  dark: { label: 'Escuro', icon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z' },
  system: { label: 'Auto', icon: 'M2 4h20v13H2z M8 21h8 M12 17v4' },
}

function pendingFor(key: NavKey, pending: number): number {
  return key === 'aprovacoes' ? pending : 0
}

function Sidebar() {
  const { user, current } = useWorkspace()
  const { signOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const items = sidebarItems(current.role, current.id, current.name)
  return (
    <nav className={s.sidebar} aria-label="Principal">
      <Link to="/portfolio" className={s.brand} aria-label={`${PRODUCT_NAME}, ir para o portfólio`}>
        <span className={s.brandMark}>
          <BrandMark />
        </span>
        <span className={s.brandText}>
          <span className={s.brandName}>{PRODUCT_NAME}</span>
          <span className={s.brandSub}>{PRODUCT_TAGLINE}</span>
        </span>
      </Link>

      <WorkspaceSwitcherDesktop />

      <div className={`${s.navList} ${s.navScroll}`}>
        {items.map((it) => {
          const n = pendingFor(it.key, current.pending)
          return (
            <div key={it.key} className={s.navList}>
              {it.head && <span className={s.navHead}>{it.head}</span>}
              <NavLink to={it.to} end={it.key === 'dashboard'} className={s.navLink}>
                <Icon path={ICON_PATHS[it.key]} />
                <span className={s.navLabel}>{it.label}</span>
                {n > 0 && (
                  <span className={s.badge} aria-label={`${n} pendentes`}>
                    {n}
                  </span>
                )}
              </NavLink>
            </div>
          )
        })}
      </div>

      <div className={s.sideFooter}>
        <div role="group" aria-label="Tema da interface" className={s.themeGroup}>
          {THEME_CYCLE.map((t) => (
            <button
              key={t}
              type="button"
              className={s.themeBtn}
              aria-pressed={theme === t}
              aria-label={`Tema ${THEME_META[t].label}`}
              title={`Tema ${THEME_META[t].label}`}
              onClick={() => setTheme(t)}
            >
              <Icon path={THEME_META[t].icon} size={16} />
              {THEME_META[t].label}
            </button>
          ))}
        </div>
        <div className={s.userRow}>
          <Link
            to="/perfil"
            className={s.userLink}
            aria-label={`Meu perfil: ${user.name}, ${ROLE_LABEL[current.role]}`}
          >
            <span className={s.userAvatar} aria-hidden="true">
              {user.initials}
            </span>
            <span className={s.userText}>
              <span className={s.wsName}>{user.name}</span>
              <span className={s.wsRole}>
                {user.isOwner ? 'Proprietário' : ROLE_LABEL[current.role]}
              </span>
            </span>
          </Link>
          <button
            type="button"
            className={s.iconLink}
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
  const { theme, cycle } = useTheme()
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
        <button
          type="button"
          className={s.iconLink}
          onClick={cycle}
          aria-label={`Alternar tema. Agora: ${THEME_META[theme].label}`}
        >
          <Icon path={THEME_META[theme].icon} />
        </button>
        <Link to="/perfil" className={s.iconLink} aria-label="Meu perfil">
          <span
            className={s.userAvatar}
            style={{ width: 34, height: 34, flexBasis: 34, fontSize: 12 }}
          >
            {user.initials}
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
                <span className={s.tabBadge} aria-label={`${n} pendentes`}>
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
export function Shell() {
  return (
    <div className={s.root}>
      <a href="#conteudo" className={s.skip} onClick={focusMain}>
        Pular para o conteúdo
      </a>
      <Sidebar />
      <MobileChrome />
      <main className={s.main} id="conteudo" tabIndex={-1}>
        <OfflineBanner />
        <Outlet />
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
