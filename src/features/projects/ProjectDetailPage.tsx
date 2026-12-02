import { Link, useNavigate, useParams } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import { NotFoundScreen } from '@/app/ErrorScreens'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { Skeleton } from '@/components/Skeleton'
import { StatusChip } from '@/components/StatusChip'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { formatDate, formatPeriod } from '@/lib/dates'
import { formatBRL, formatPct, percentOf, toDecimal } from '@/lib/money'
import { useExpenseList, useLookups } from '@/features/expenses/hooks'
import { DEFAULT_PARAMS } from '@/features/expenses/filters'
import { canCreate } from '@/features/expenses/permissions'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import { useProject, useProjectCategories } from './hooks'
import { ProjectFormDrawer } from './ProjectFormDrawer'
import s from './projects.module.css'

export function ProjectDetailPage({ mode = 'view' }: { mode?: 'view' | 'edit' }) {
  const { id } = useParams()
  const { current, user } = useWorkspace()
  const ws = current.id
  const navigate = useNavigate()
  const project = useProject(ws, id)
  const categories = useProjectCategories(ws, id)
  const lookups = useLookups(ws)
  const alertAt = lookups.data?.settings.alert_pct ?? 70
  const mayEdit = canCreate({ role: current.role, userId: user.id, archived: current.archived })
  const expenses = useExpenseList(ws, { ...DEFAULT_PARAMS, project: id ?? '', size: 6 })

  if (project.isPending) {
    return (
      <div
        aria-busy="true"
        role="status"
        aria-label="Carregando"
        style={{ display: 'grid', gap: 16 }}
      >
        <Skeleton width={260} height={32} />
        <Skeleton height={100} />
        <Skeleton height={220} />
      </div>
    )
  }
  if (project.isError) {
    return (
      <div role="alert">
        <p className={b.error}>{friendlyError(project.error)}</p>
        <Button variant="secondary" onClick={() => void project.refetch()}>
          Tentar de novo
        </Button>
      </div>
    )
  }
  if (project.data === null) return <NotFoundScreen home={`/e/${ws}/projetos`} />

  const p = project.data.project
  const sum = p.summary
  const uso = Number(sum?.usoPct ?? 0)
  const hot = uso >= alertAt
  const saldo = toDecimal(sum?.saldo ?? p.budget)

  const kpis = [
    { label: 'Orçamento', value: formatBRL(p.budget), cls: '' },
    { label: 'Realizado', value: formatBRL(sum?.realizado ?? 0), cls: '' },
    { label: 'A pagar', value: formatBRL(sum?.aPagar ?? 0), cls: s.warn },
    { label: 'Saldo disponível', value: formatBRL(saldo), cls: saldo.isNegative() ? s.err : s.ok },
  ]

  return (
    <>
      <nav aria-label="Você está em" className={s.crumbs}>
        <Link to={`/e/${ws}/projetos`}>Projetos</Link> <span aria-hidden="true">›</span>{' '}
        <span aria-current="page" style={{ color: 'var(--text)' }}>
          {p.name}
        </span>
      </nav>

      <PageHeader
        title={p.name}
        subtitle={[
          formatPeriod(p.startDate, p.endDate),
          sum ? `alerta a partir de ${alertAt}%` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
            <Link to={`/e/${ws}/relatorios?projeto=${p.id}`} className={`${b.btn} ${b.secondary}`}>
              <Download size={16} aria-hidden="true" />
              Exportar
            </Link>
            {mayEdit && (
              <Link to={`/e/${ws}/projetos/${p.id}/editar`} className={`${b.btn} ${b.secondary}`}>
                Editar projeto
              </Link>
            )}
            {mayEdit && !p.archived && (
              <Link to={`/e/${ws}/lancamentos/novo`} className={`${b.btn} ${b.primary}`}>
                <Plus size={16} aria-hidden="true" />
                Novo lançamento
              </Link>
            )}
          </div>
        }
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {p.archived ? (
          <StatusChip status="recusado" label="Arquivado" />
        ) : hot ? (
          <StatusChip status="a_pagar" label={`Atenção: ${formatPct(uso)} usado`} />
        ) : (
          <StatusChip status="pago" label={`Dentro do orçamento: ${formatPct(uso)} usado`} />
        )}
      </div>

      {p.archived && (
        <p role="note" className={s.archivedNote}>
          Este projeto está arquivado: fica só para consulta e não entra nos totais. Para voltar a
          usá-lo, reative-o em “Editar projeto”.
        </p>
      )}

      {!p.archived && (
        <section aria-label="Indicadores do projeto" className={s.kpis}>
          {kpis.map((k) => (
            <div key={k.label} className={s.kpi}>
              <span className={s.kpiLabel}>{k.label}</span>
              <span className={`${s.kpiValue} ${k.cls}`}>{k.value}</span>
            </div>
          ))}
        </section>
      )}

      {!p.archived && (
        <section className={s.panel} aria-labelledby="cat-title">
          <h2 id="cat-title" className={s.h2}>
            Orçado x realizado por categoria
          </h2>
          <p className={s.help}>Categorias acima de {alertAt}% do orçamento aparecem em alerta.</p>
          {categories.isPending ? (
            <Skeleton height={120} />
          ) : categories.isError ? (
            <p role="alert" className={b.error}>
              {friendlyError(categories.error)}
            </p>
          ) : categories.data.length === 0 ? (
            <p className={s.dim}>
              Nenhum orçamento por categoria foi definido. Distribua o orçamento em “Editar
              projeto”.
            </p>
          ) : (
            <div
              className={s.tableWrap}
              tabIndex={0}
              role="region"
              aria-label="Tabela com rolagem horizontal"
            >
              <table className={`${s.table} rtable`}>
                <caption className="sr-only">
                  Orçamento e realizado por categoria neste projeto
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Categoria</th>
                    <th scope="col" className={s.right}>
                      Orçado
                    </th>
                    <th scope="col" className={s.right}>
                      Realizado
                    </th>
                    <th scope="col" className={s.useCell}>
                      Uso
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {categories.data.map((c) => {
                    const pct = Number(percentOf(c.realizado, c.orcamento))
                    const catHot = Number(c.orcamento) > 0 && pct >= alertAt
                    return (
                      <tr key={c.category_id}>
                        <th scope="row">{c.category_name}</th>
                        <td className={`${s.right} ${s.num} ${s.dim}`} data-label="Orçado">
                          {formatBRL(c.orcamento)}
                        </td>
                        <td className={`${s.right} ${s.num}`} data-label="Realizado">
                          {formatBRL(c.realizado)}
                        </td>
                        <td className={s.useCell} data-label="Uso">
                          <div className={s.useBar}>
                            <div className={s.track} aria-hidden="true">
                              <div
                                className={`${s.fill} ${catHot ? s.fillHot : ''}`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                            <span className={`${s.pct} ${catHot ? s.warn : ''}`}>
                              {Number(c.orcamento) > 0 ? formatPct(pct) : '—'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className={s.panel} aria-labelledby="exp-title">
        <div className={s.panelHead}>
          <h2 id="exp-title" className={s.h2}>
            Lançamentos deste projeto
          </h2>
          <Link
            to={{ pathname: `/e/${ws}/lancamentos`, search: `?projeto=${p.id}` }}
            className="tapLink"
            style={{ fontWeight: 600 }}
          >
            Ver todos
          </Link>
        </div>
        {expenses.isPending ? (
          <Skeleton height={120} />
        ) : expenses.isError ? (
          <p role="alert" className={b.error}>
            {friendlyError(expenses.error)}
          </p>
        ) : expenses.data.rows.length === 0 ? (
          <p className={s.dim}>Nenhum lançamento neste projeto ainda.</p>
        ) : (
          <div
            className={s.tableWrap}
            tabIndex={0}
            role="region"
            aria-label="Tabela com rolagem horizontal"
          >
            <table className={`${s.table} rtable`}>
              <caption className="sr-only">Últimos lançamentos do projeto</caption>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Descrição</th>
                  <th scope="col">Status</th>
                  <th scope="col" className={s.right}>
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {expenses.data.rows.map((r) => (
                  <tr key={r.id}>
                    <td className={s.date} data-label="Data">
                      {formatDate(r.occurred_on)}
                    </td>
                    <td data-label="">
                      <Link
                        to={`/e/${ws}/lancamentos/${r.id}`}
                        className={s.strong}
                        style={{ color: 'var(--text)' }}
                      >
                        {r.description}
                      </Link>
                      <div className={b.help}>{r.category_name}</div>
                    </td>
                    <td data-label="Status">
                      <StatusChip status={r.status_display} />
                    </td>
                    <td className={`${s.right} ${s.num} ${s.strong}`} data-label="Valor">
                      {formatBRL(r.amount_brl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {mode === 'edit' && mayEdit && (
        <ProjectFormDrawer
          ws={ws}
          projectId={p.id}
          onClose={() => navigate(`/e/${ws}/projetos/${p.id}`)}
          onSaved={() => navigate(`/e/${ws}/projetos/${p.id}`)}
        />
      )}
    </>
  )
}
