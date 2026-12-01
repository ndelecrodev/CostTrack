const pad = (n: number) => String(n).padStart(2, '0')

/** "Hoje, 00:12", "Ontem, 18:40", "27/11, 09:05" or "Nunca acessou". */
export function formatLastSeen(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Nunca acessou'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Nunca acessou'
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000)
  if (days === 0) return `Hoje, ${time}`
  if (days === 1) return `Ontem, ${time}`
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}${d.getFullYear() === now.getFullYear() ? '' : `/${d.getFullYear()}`}, ${time}`
}

export const ROLE_HELP = [
  {
    role: 'admin',
    name: 'Administrador',
    text: 'Tudo que o gestor faz, mais aprovar custos, gerenciar a equipe, categorias e regras deste espaço.',
  },
  {
    role: 'gestor',
    name: 'Gestor',
    text: 'Cria e edita lançamentos e projetos. Não altera perfis da equipe.',
  },
  {
    role: 'leitor',
    name: 'Leitor',
    text: 'Só visualiza painéis, projetos e lançamentos. Não cria nem edita nada.',
  },
] as const

export const ROLE_OPTION_LABEL = {
  leitor: 'Leitor — só consulta e exporta',
  gestor: 'Gestor — cria e edita lançamentos',
  admin: 'Administrador — também aprova e gerencia',
} as const
