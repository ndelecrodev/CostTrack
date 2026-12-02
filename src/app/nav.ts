export type Role = 'admin' | 'gestor' | 'leitor'

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador',
  gestor: 'Gestor',
  leitor: 'Leitor',
}

export type NavKey =
  | 'portfolio'
  | 'espacos'
  | 'dashboard'
  | 'lancamentos'
  | 'aprovacoes'
  | 'projetos'
  | 'relatorios'
  | 'equipe'
  | 'config'
  | 'perfil'
  | 'ajuda'

export interface NavItem {
  key: NavKey
  label: string
  to: string
  /** Section heading rendered above the item (desktop sidebar). */
  head?: string
}

export const ICON_PATHS: Record<NavKey | 'sair', string> = {
  portfolio: 'M3 3h18v6H3z M3 13h8v8H3z M15 13h6v8h-6z',
  espacos:
    'M3 21h18 M6 21V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v16 M14 9h3a1 1 0 0 1 1 1v11 M9 8h2 M9 12h2 M9 16h2',
  dashboard: 'M3 3h7v9H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 16h7v5H3z',
  lancamentos: 'M3 7h18v12H3z M3 7l2-3h14l2 3 M16 13h2',
  aprovacoes: 'M22 11.1V12a10 10 0 1 1-5.9-9.1 M22 4L12 14l-3-3',
  projetos: 'M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  relatorios: 'M3 3v18h18 M7 14l4-4 4 3 5-6',
  equipe:
    'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7 M21 20v-2a4 4 0 0 0-3-3.9 M16 3.1a3.5 3.5 0 0 1 0 6.8',
  config: 'M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M20 18h0 M14 4v4 M8 10v4 M16 16v4',
  perfil: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  ajuda: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
  sair: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
}

/** Items hidden for each role in the current workspace. */
const HIDDEN: Record<Role, NavKey[]> = {
  admin: [],
  gestor: ['equipe', 'config'],
  leitor: ['aprovacoes', 'equipe', 'config'],
}

export function can(role: Role, key: NavKey): boolean {
  return !HIDDEN[role].includes(key)
}

/** Desktop sidebar items for the given role and workspace. */
export function sidebarItems(role: Role, wsId: string, wsName: string): NavItem[] {
  const base = `/e/${wsId}`
  const all: NavItem[] = [
    { key: 'portfolio', label: 'Portfólio', to: '/portfolio', head: 'Plataforma' },
    { key: 'espacos', label: 'Espaços', to: '/espacos' },
    { key: 'ajuda', label: 'Ajuda', to: '/ajuda' },
    { key: 'dashboard', label: 'Visão geral', to: base, head: wsName },
    { key: 'lancamentos', label: 'Lançamentos', to: `${base}/lancamentos` },
    { key: 'aprovacoes', label: 'Aprovações', to: `${base}/aprovacoes` },
    { key: 'projetos', label: 'Projetos', to: `${base}/projetos` },
    { key: 'relatorios', label: 'Relatórios', to: `${base}/relatorios` },
    { key: 'equipe', label: 'Equipe', to: `${base}/equipe`, head: 'Administração' },
    { key: 'config', label: 'Configurações', to: `${base}/configuracoes/categorias` },
  ]
  return all.filter((i) => can(role, i.key))
}

/** Bottom navigation (mobile). The "Mais" button is rendered separately. */
export function mobileTabs(role: Role, wsId: string): NavItem[] {
  const base = `/e/${wsId}`
  const dash: NavItem = { key: 'dashboard', label: 'Início', to: base }
  const exp: NavItem = { key: 'lancamentos', label: 'Custos', to: `${base}/lancamentos` }
  const apr: NavItem = { key: 'aprovacoes', label: 'Aprovar', to: `${base}/aprovacoes` }
  const prj: NavItem = { key: 'projetos', label: 'Projetos', to: `${base}/projetos` }
  const rel: NavItem = { key: 'relatorios', label: 'Relatórios', to: `${base}/relatorios` }
  return role === 'leitor' ? [dash, exp, prj, rel] : [dash, exp, apr, prj]
}

/** Items in the "Mais" sheet (mobile). */
export function moreItems(role: Role, wsId: string): NavItem[] {
  const base = `/e/${wsId}`
  const items: NavItem[] = [
    { key: 'portfolio', label: 'Portfólio (todos os espaços)', to: '/portfolio' },
    { key: 'espacos', label: 'Espaços de trabalho', to: '/espacos' },
  ]
  if (role !== 'leitor')
    items.push({ key: 'relatorios', label: 'Relatórios', to: `${base}/relatorios` })
  if (role === 'admin') {
    items.push({ key: 'equipe', label: 'Equipe', to: `${base}/equipe` })
    items.push({ key: 'config', label: 'Configurações', to: `${base}/configuracoes/categorias` })
  }
  items.push({ key: 'ajuda', label: 'Ajuda', to: '/ajuda' })
  items.push({ key: 'perfil', label: 'Meu perfil', to: '/perfil' })
  return items
}
