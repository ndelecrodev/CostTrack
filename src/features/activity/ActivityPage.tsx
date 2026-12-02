import { useState } from 'react'
import { Download, History } from 'lucide-react'
import { ForbiddenScreen } from '@/app/ErrorScreens'
import { ROLE_LABEL } from '@/app/nav'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { EmptyState } from '@/components/EmptyState'
import { Field, Select } from '@/components/Field'
import { Pagination } from '@/components/Pagination'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { useMembers } from '@/features/team/hooks'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import { friendlyError } from '@/lib/errors'
import { count } from '@/lib/plural'
import s from './activity.module.css'
import { EMPTY_FILTER, EXPORT_LIMIT, fetchActivityForExport, type ActivityFilter } from './api'
import { useActivity } from './hooks'
import {
  ACTIONS,
  PERIOD_OPTIONS,
  downloadActivity,
  entityLabel,
  formatDateTime,
  periodDates,
  type ActivityPeriod,
} from './labels'

interface Draft {
  actor: string
  action: string
  period: ActivityPeriod
  q: string
}

const DEFAULTS: Draft = { actor: '', action: '', period: '30d', q: '' }

function toFilter(d: Draft, page: number): ActivityFilter {
  const { from, to } = periodDates(d.period)
  return { ...EMPTY_FILTER, actor: d.actor, action: d.action, q: d.q, from, to, page }
}

export function ActivityPage() {
  const { current } = useWorkspace()
  // The database is the real barrier; this keeps people out of a screen they cannot use.
  if (current.role !== 'admin') {
    return <ForbiddenScreen roleLabel={ROLE_LABEL[current.role]} home={`/e/${current.id}`} />
  }
  return <ActivityView />
}

function ActivityView() {
  const { current } = useWorkspace()
  const ws = current.id
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(DEFAULTS)
  const [page, setPage] = useState(1)
  const [exporting, setExporting] = useState(false)
  const filter = toFilter(draft, page)
  const q = useActivity(ws, filter)
  const members = useMembers(ws)

  function change(patch: Partial<Draft>) {
    setDraft({ ...draft, ...patch })
    setPage(1)
  }

  async function exportLog() {
    setExporting(true)
    try {
      const { rows, truncated } = await fetchActivityForExport(ws, filter)
      downloadActivity(rows, current.name)
      toast.show(
        truncated
          ? `Exportamos os ${EXPORT_LIMIT.toLocaleString('pt-BR')} registros mais recentes.`
          : 'Registro exportado.',
      )
    } catch (err) {
      toast.show(friendlyError(err))
    } finally {
      setExporting(false)
    }
  }

  const rows = q.data?.rows ?? []
  const total = q.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / filter.size))
  const filtered =
    draft.actor !== '' || draft.action !== '' || draft.q !== '' || draft.period !== '30d'

  return (
    <>
      <PageHeader
        title="Registro de atividade"
        subtitle="Quem fez o quê, e quando. O registro não pode ser editado nem apagado."
        actions={
          <Button variant="secondary" onClick={() => void exportLog()} loading={exporting}>
            <Download size={16} aria-hidden="true" />
            Exportar registro
          </Button>
        }
      />

      <form
        className={s.filters}
        role="search"
        aria-label="Filtros do registro"
        onSubmit={(e) => e.preventDefault()}
      >
        <Select
          label="Quem"
          value={draft.actor}
          onChange={(e) => change({ actor: e.target.value })}
        >
          <option value="">Todas as pessoas</option>
          {(members.data ?? []).map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name}
            </option>
          ))}
        </Select>
        <Select
          label="Ação"
          value={draft.action}
          onChange={(e) => change({ action: e.target.value })}
        >
          <option value="">Todas as ações</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
        <Select
          label="Período"
          value={draft.period}
          onChange={(e) => change({ period: e.target.value as ActivityPeriod })}
        >
          {PERIOD_OPTIONS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
        <Field
          label="Buscar no detalhe"
          type="search"
          value={draft.q}
          maxLength={80}
          onChange={(e) => change({ q: e.target.value })}
        />
        <Button
          variant="ghost"
          type="button"
          disabled={!filtered}
          onClick={() => {
            setDraft(DEFAULTS)
            setPage(1)
          }}
        >
          Limpar filtros
        </Button>
      </form>

      <section className={s.panel} aria-label="Registro de atividade, mais recentes primeiro">
        {q.isPending ? (
          <div
            style={{ padding: 24, display: 'grid', gap: 12 }}
            role="status"
            aria-label="Carregando"
          >
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </div>
        ) : q.isError ? (
          <div style={{ padding: 24 }} role="alert">
            <p className={b.error}>{friendlyError(q.error)}</p>
            <Button variant="secondary" onClick={() => void q.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<History size={24} />}
            title="Nenhum registro encontrado"
            text="Ajuste os filtros para ver outras atividades."
          />
        ) : (
          <>
            <div
              className={s.tableWrap}
              tabIndex={0}
              role="region"
              aria-label="Tabela com rolagem horizontal"
            >
              <table className={s.table}>
                <caption className="sr-only">Registro de atividade, mais recentes primeiro</caption>
                <thead>
                  <tr>
                    <th scope="col">Quando</th>
                    <th scope="col">Quem</th>
                    <th scope="col">Ação</th>
                    <th scope="col">Item e detalhe</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className={s.when}>{formatDateTime(r.at)}</td>
                      <td>{r.actor_name}</td>
                      <td>{r.action}</td>
                      <td>
                        <div className={s.item}>{entityLabel(r.entity)}</div>
                        <div className={s.det}>{r.summary}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={s.cards} role="list" aria-label="Registro de atividade">
              {rows.map((r) => (
                <article key={r.id} role="listitem" className={s.card}>
                  <span className={s.when}>{formatDateTime(r.at)}</span>
                  <span>
                    <strong>{r.actor_name}</strong> · {r.action}
                  </span>
                  <span className={s.item}>{entityLabel(r.entity)}</span>
                  <span className={s.det}>{r.summary}</span>
                </article>
              ))}
            </div>
            <div className={s.foot}>
              <span>
                {rows.length} de {count(total, 'registro', 'registros')}
              </span>
              <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </div>
          </>
        )}
      </section>
    </>
  )
}
