import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Building2, Info, Plus } from 'lucide-react'
import { PageHeader } from '@/app/Shell'
import { ROLE_LABEL } from '@/app/nav'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { count } from '@/lib/plural'
import { formatBRL } from '@/lib/money'
import { Picture } from '@/components/Picture'
import { workspaceColor, workspaceInitials } from './avatar'
import type { Space } from './api'
import { useAccount, useSetArchived, useSpaceStats } from './hooks'
import { NewSpaceDrawer } from './NewSpaceDrawer'
import { rememberWorkspace } from './gate'
import s from './spaces.module.css'

export function SpacesPage({ newOpen = false }: { newOpen?: boolean }) {
  const navigate = useNavigate()
  const toast = useToast()
  const account = useAccount()
  const setArchived = useSetArchived()
  const spaces = account.data?.spaces ?? []
  const isOwner = account.data?.profile.is_owner ?? false
  const stats = useSpaceStats(spaces.map((x) => x.id))

  if (newOpen && account.data && !isOwner) return <Navigate to="/espacos" replace />

  const active = spaces.filter((x) => !x.archived)
  const archived = spaces.filter((x) => x.archived)

  async function reactivate(space: Space) {
    try {
      await setArchived.mutateAsync({
        id: space.id,
        name: space.name,
        description: space.description,
        archived: false,
      })
      toast.show(`${space.name} reativado.`)
    } catch (err) {
      toast.show(friendlyError(err))
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Espaços de trabalho"
        subtitle="Cada espaço é uma empresa ou negócio, com equipe, projetos, categorias e regras próprios."
        actions={
          isOwner ? (
            <Link to="/espacos/novo" className={`${b.btn} ${b.primary}`}>
              <Plus size={16} aria-hidden="true" />
              Novo espaço
            </Link>
          ) : undefined
        }
      />

      {isOwner && (
        <div role="note" className={s.note}>
          <Info size={20} aria-hidden="true" />
          <span>
            Você é o <strong>proprietário</strong> da plataforma: só você cria espaços. Os dados de
            um espaço nunca aparecem em outro, e cada pessoa vê apenas os espaços em que foi
            adicionada.
          </span>
        </div>
      )}

      {account.isLoading ? (
        <div className={s.grid} aria-busy="true">
          <Skeleton height={200} />
          <Skeleton height={200} />
        </div>
      ) : account.isError ? (
        <p role="alert" className={b.error}>
          {friendlyError(account.error)}
        </p>
      ) : active.length === 0 ? (
        <EmptyState
          icon={<Building2 size={24} />}
          title="Nenhum espaço ativo"
          text="Você não participa de nenhum espaço ativo no momento."
        />
      ) : (
        <section aria-label="Espaços ativos" className={s.grid}>
          {active.map((space) => {
            const st = stats.data?.[space.id]
            return (
              <article key={space.id} className={s.card}>
                <div className={s.cardHead}>
                  <span
                    className={s.avatar}
                    style={{ background: workspaceColor(space.id) }}
                    aria-hidden="true"
                  >
                    <Picture path={space.logo_path} initials={workspaceInitials(space.name)} />
                  </span>
                  <div className={s.grow}>
                    <h2 className={s.cardTitle}>{space.name}</h2>
                    {space.description && <p className={s.cardDesc}>{space.description}</p>}
                  </div>
                  <span className={s.role}>{ROLE_LABEL[space.role]}</span>
                </div>
                <dl className={s.stats}>
                  <div>
                    <dt>Projetos</dt>
                    <dd>{st ? count(st.projects, 'ativo', 'ativos') : '—'}</dd>
                  </div>
                  <div>
                    <dt>Pessoas</dt>
                    <dd>{st ? st.people : '—'}</dd>
                  </div>
                  <div>
                    <dt>Orçamento</dt>
                    <dd>{st ? formatBRL(st.budget) : '—'}</dd>
                  </div>
                </dl>
                <div className={s.cardActions}>
                  <Link
                    to={`/e/${space.id}`}
                    className={`${b.btn} ${b.primary}`}
                    onClick={() => rememberWorkspace(space.id)}
                  >
                    Abrir espaço<span className="sr-only"> {space.name}</span>
                  </Link>
                  {space.role === 'admin' && (
                    <Link
                      to={`/e/${space.id}/configuracoes/espaco`}
                      className={`${b.btn} ${b.secondary}`}
                    >
                      Configurar<span className="sr-only"> {space.name}</span>
                    </Link>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      )}

      {archived.length > 0 && (
        <section aria-labelledby="archived-title" className={s.archivedSection}>
          <h2 id="archived-title" className={s.archivedTitle}>
            Arquivados
          </h2>
          {archived.map((space) => (
            <div key={space.id} className={s.archivedRow}>
              <span className={`${s.avatar} ${s.avatarSm}`} aria-hidden="true">
                <Picture path={space.logo_path} initials={workspaceInitials(space.name)} />
              </span>
              <div className={s.archivedInfo}>
                <div className={s.archivedName}>{space.name}</div>
                <div className={s.archivedMeta}>Arquivado · somente leitura</div>
              </div>
              <span className={`${s.role} ${s.roleMuted}`}>Arquivado</span>
              <Link to={`/e/${space.id}`} className={`${b.btn} ${b.secondary}`}>
                Consultar
              </Link>
              {(space.role === 'admin' || isOwner) && (
                <Button
                  variant="secondary"
                  loading={setArchived.isPending}
                  onClick={() => void reactivate(space)}
                >
                  Reativar
                </Button>
              )}
            </div>
          ))}
          <p className={s.hint}>
            Espaços arquivados continuam acessíveis para consulta e exportação, mas ninguém lança
            custos neles e eles saem do Portfólio.
          </p>
        </section>
      )}

      <NewSpaceDrawer open={newOpen} onClose={() => navigate('/espacos')} />
    </>
  )
}
