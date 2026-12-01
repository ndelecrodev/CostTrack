import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FolderOpen, Plus } from 'lucide-react'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton } from '@/components/Skeleton'
import { StatusChip } from '@/components/StatusChip'
import { Tabs } from '@/components/Tabs'
import { UsageBar, UsageLegend } from '@/components/UsageBar'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { formatPeriod } from '@/lib/dates'
import { formatBRL, percentOf, toDecimal } from '@/lib/money'
import { canCreate } from '@/features/expenses/permissions'
import { useLookups } from '@/features/expenses/hooks'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import type { ProjectListItem } from './api'
import { useProjects } from './hooks'
import { ProjectFormDrawer } from './ProjectFormDrawer'
import s from './projects.module.css'

export function ProjectBadge({ usoPct, alertAt }: { usoPct: number; alertAt: number }) {
  return usoPct >= alertAt ? (
    <StatusChip status="a_pagar" label="Atenção" />
  ) : (
    <StatusChip status="pago" label="Dentro do orçamento" />
  )
}

function ProjectCard({ ws, p, alertAt }: { ws: string; p: ProjectListItem; alertAt: number }) {
  const sum = p.summary
  const uso = Number(sum?.usoPct ?? 0)
  const payable = Number(percentOf(sum?.aPagar ?? 0, p.budget))
  const saldo = toDecimal(sum?.saldo ?? p.budget)
  return (
    <article className={s.card}>
      <div className={s.cardHead}>
        <div style={{ minWidth: 0 }}>
          <h2 className={s.name}>
            <Link to={`/e/${ws}/projetos/${p.id}`}>{p.name}</Link>
          </h2>
          <p className={s.sub}>{formatPeriod(p.startDate, p.endDate) || 'Sem período definido'}</p>
        </div>
        <ProjectBadge usoPct={uso} alertAt={alertAt} />
      </div>

      <div className={s.usage}>
        <div className={s.spentRow}>
          <span className={s.spent}>{formatBRL(sum?.realizado ?? 0)}</span>
          <span className={s.of}>de {formatBRL(p.budget)}</span>
        </div>
        <UsageBar
          realized={uso}
          payable={payable}
          alertAt={alertAt}
          label={`Realizado ${uso}% e a pagar ${payable}% do orçamento`}
        />
        <UsageLegend realized={uso} payable={payable} />
      </div>

      <dl className={s.stats}>
        <div>
          <dt>A pagar</dt>
          <dd>{formatBRL(sum?.aPagar ?? 0)}</dd>
        </div>
        <div>
          <dt>Saldo</dt>
          <dd className={saldo.isNegative() ? s.err : s.ok}>{formatBRL(saldo)}</dd>
        </div>
        <div>
          <dt>Maior categoria</dt>
          <dd>{p.topCategory ?? '—'}</dd>
        </div>
      </dl>
    </article>
  )
}

export function ProjectsPage({ mode = 'list' }: { mode?: 'list' | 'new' }) {
  const { current, user } = useWorkspace()
  const ws = current.id
  const navigate = useNavigate()
  const projects = useProjects(ws)
  const lookups = useLookups(ws)
  const [tab, setTab] = useState<'ativos' | 'arquivados'>('ativos')
  const mayEdit = canCreate({ role: current.role, userId: user.id, archived: current.archived })
  const alertAt = lookups.data?.settings.alert_pct ?? 70

  const all = useMemo(() => projects.data ?? [], [projects.data])
  const active = all.filter((p) => !p.archived)
  const archived = all.filter((p) => p.archived)
  const shown = tab === 'ativos' ? active : archived

  return (
    <>
      <PageHeader
        title="Projetos"
        subtitle="Orçamento, realizado e saldo de cada projeto"
        actions={
          mayEdit ? (
            <Link to={`/e/${ws}/projetos/novo`} className={`${b.btn} ${b.primary}`}>
              <Plus size={16} aria-hidden="true" />
              Novo projeto
            </Link>
          ) : undefined
        }
      />

      <Tabs
        label="Situação dos projetos"
        value={tab}
        onChange={(id) => setTab(id as 'ativos' | 'arquivados')}
        items={[
          { id: 'ativos', label: `Ativos · ${active.length}` },
          { id: 'arquivados', label: `Arquivados · ${archived.length}` },
        ]}
      />

      <div role="tabpanel" id={`tab-panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {projects.isPending ? (
          <div className={s.grid} aria-busy="true" role="status" aria-label="Carregando projetos">
            <Skeleton height={240} />
            <Skeleton height={240} />
          </div>
        ) : projects.isError ? (
          <div role="alert">
            <p className={b.error}>{friendlyError(projects.error)}</p>
            <Button variant="secondary" onClick={() => void projects.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<FolderOpen size={24} />}
            title={tab === 'ativos' ? 'Nenhum projeto ativo' : 'Nenhum projeto arquivado'}
            text={
              tab === 'ativos'
                ? 'Cadastre um projeto com o orçamento para acompanhar o que foi gasto.'
                : 'Projetos arquivados ficam aqui, só para consulta.'
            }
            action={
              tab === 'ativos' && mayEdit ? (
                <Link to={`/e/${ws}/projetos/novo`} className={`${b.btn} ${b.primary}`}>
                  Novo projeto
                </Link>
              ) : undefined
            }
          />
        ) : tab === 'ativos' ? (
          <section aria-label="Lista de projetos" className={s.grid}>
            {shown.map((p) => (
              <ProjectCard key={p.id} ws={ws} p={p} alertAt={alertAt} />
            ))}
          </section>
        ) : (
          <section aria-label="Projetos arquivados" style={{ display: 'grid', gap: 12 }}>
            {shown.map((p) => (
              <div key={p.id} className={s.archivedRow}>
                <div className={s.archivedInfo}>
                  <div className={s.strong}>{p.name}</div>
                  <div className={s.sub}>
                    {formatPeriod(p.startDate, p.endDate) || 'Sem período'} · orçamento{' '}
                    {formatBRL(p.budget)}
                  </div>
                </div>
                <StatusChip status="recusado" label="Arquivado" />
                <Link to={`/e/${ws}/projetos/${p.id}`} className={`${b.btn} ${b.secondary}`}>
                  Abrir
                </Link>
              </div>
            ))}
          </section>
        )}
      </div>

      {mode === 'new' && mayEdit && (
        <ProjectFormDrawer
          ws={ws}
          onClose={() => navigate(`/e/${ws}/projetos`)}
          onSaved={(id) => navigate(`/e/${ws}/projetos/${id}`)}
        />
      )}
    </>
  )
}
