import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Info } from 'lucide-react'
import { ForbiddenScreen } from '@/app/ErrorScreens'
import { ROLE_LABEL } from '@/app/nav'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { Skeleton } from '@/components/Skeleton'
import { StatusChip } from '@/components/StatusChip'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { formatDate } from '@/lib/dates'
import { formatBRL, sumMoney } from '@/lib/money'
import { useLookups } from '@/features/expenses/hooks'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import type { Decision, ExpenseRow } from './api'
import {
  useApprove,
  useDecisionCounts,
  useDecisions,
  useQueue,
  useReject,
  useResubmit,
} from './hooks'
import s from './approvals.module.css'

const MIN_REASON = 3

function formatWhen(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${day}/${month}, ${hh}:${mm}`
}

function Meta({ r }: { r: ExpenseRow }) {
  const parts = [r.vendor_name, r.project_name, r.category_name].filter(Boolean)
  return (
    <>
      <div className={s.meta}>{parts.join(' · ')}</div>
      <div className={s.by}>
        Pedido por {r.created_by_name ?? 'alguém da equipe'} em{' '}
        {formatDate(r.created_at.slice(0, 10))}
      </div>
    </>
  )
}

export function ApprovalsPage() {
  const { current, user } = useWorkspace()
  const ws = current.id
  const toast = useToast()
  const isAdmin = current.role === 'admin' && !current.archived
  const isLeitor = current.role === 'leitor'

  const queue = useQueue(ws, user.id, current.role !== 'admin')
  const decisions = useDecisions(ws, current.role === 'admin')
  const counts = useDecisionCounts(ws, current.role === 'admin')
  const lookups = useLookups(ws)
  const approve = useApprove(ws)
  const reject = useReject(ws)
  const resubmit = useResubmit(ws)

  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const all = useMemo(() => queue.data ?? [], [queue.data])
  const pending = useMemo(() => all.filter((r) => r.status === 'em_aprovacao'), [all])
  const rejected = useMemo(() => all.filter((r) => r.status === 'recusado'), [all])
  const pendingTotal = sumMoney(pending.map((r) => r.amount_brl))

  if (isLeitor) return <ForbiddenScreen roleLabel={ROLE_LABEL.leitor} home={`/e/${ws}`} />

  function startReject(id: string) {
    setRejectingId(id)
    setReason('')
    setReasonError('')
  }

  async function doApprove(r: ExpenseRow) {
    setBusyId(r.id)
    try {
      await approve.mutateAsync(r.id)
      toast.show(`“${r.description}” aprovado. Já aparece em A pagar.`)
    } catch (err) {
      toast.show(friendlyError(err))
    } finally {
      setBusyId(null)
    }
  }

  async function doReject(r: ExpenseRow) {
    if (reason.trim().length < MIN_REASON) {
      setReasonError('Escreva o motivo para o solicitante saber o que ajustar.')
      return
    }
    setBusyId(r.id)
    try {
      await reject.mutateAsync({ id: r.id, reason: reason.trim() })
      setRejectingId(null)
      setReason('')
      toast.show(`“${r.description}” recusado.`, {
        actionLabel: 'Desfazer',
        duration: 10_000,
        // Undo = send it back to the queue (the database re-evaluates the approval rule).
        onAction: () => {
          resubmit.mutateAsync(r.id).then(
            () => toast.show('Recusa desfeita. O pedido voltou para a fila.'),
            (err: unknown) => toast.show(friendlyError(err)),
          )
        },
      })
    } catch (err) {
      setReasonError(friendlyError(err))
    } finally {
      setBusyId(null)
    }
  }

  async function doResubmit(r: ExpenseRow) {
    setBusyId(r.id)
    try {
      await resubmit.mutateAsync(r.id)
      toast.show(`“${r.description}” reenviado.`)
    } catch (err) {
      toast.show(friendlyError(err))
    } finally {
      setBusyId(null)
    }
  }

  const limitText = lookups.data ? formatBRL(lookups.data.settings.approval_limit) : null

  return (
    <>
      <PageHeader
        title="Aprovações"
        subtitle={
          isAdmin
            ? 'Custos acima do limite esperam o aval de um administrador antes de virarem “a pagar”.'
            : 'Acompanhe os seus pedidos que dependem de aprovação.'
        }
      />

      <div className={s.kpis}>
        <div className={s.kpi}>
          <div className={s.kpiLabel}>
            {current.role === 'admin' ? 'Aguardando você' : 'Aguardando aprovação'}
          </div>
          <div className={s.kpiValue}>
            {queue.isPending
              ? '—'
              : `${pending.length} ${pending.length === 1 ? 'pedido' : 'pedidos'}`}
          </div>
          <div className={`${s.kpiSub} ${s.kpiWarn}`}>
            {queue.isPending ? '' : formatBRL(pendingTotal)}
          </div>
        </div>
        {current.role === 'admin' && (
          <>
            <div className={s.kpi}>
              <div className={s.kpiLabel}>Aprovados (30 dias)</div>
              <div className={s.kpiValue}>{counts.data?.approved ?? '—'}</div>
            </div>
            <div className={s.kpi}>
              <div className={s.kpiLabel}>Recusados (30 dias)</div>
              <div className={s.kpiValue}>{counts.data?.rejected ?? '—'}</div>
              <div className={s.kpiSub}>sempre com motivo registrado</div>
            </div>
          </>
        )}
      </div>

      {lookups.data?.settings.approval_required && limitText && (
        <div role="note" className={s.note}>
          <Info size={20} aria-hidden="true" />
          <span>
            Regra atual: lançamentos <strong>acima de {limitText}</strong> precisam de aprovação.
            Enquanto não forem aprovados, eles <strong>não entram</strong> em “Realizado” nem em “A
            pagar”.{' '}
            {current.role === 'admin' && (
              <Link to={`/e/${ws}/configuracoes/preferencias`} style={{ fontWeight: 600 }}>
                Alterar a regra
              </Link>
            )}
          </span>
        </div>
      )}

      <section aria-labelledby="pend-t" className={s.section}>
        <h2 id="pend-t" className={s.h2}>
          Pedidos pendentes
        </h2>
        {queue.isPending ? (
          <div
            aria-busy="true"
            role="status"
            aria-label="Carregando"
            style={{ display: 'grid', gap: 12 }}
          >
            <Skeleton height={140} />
            <Skeleton height={140} />
          </div>
        ) : queue.isError ? (
          <div role="alert">
            <p className={b.error}>{friendlyError(queue.error)}</p>
            <Button variant="secondary" onClick={() => void queue.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : pending.length === 0 ? (
          <div role="status" className={s.empty}>
            <div className={s.emptyTitle}>Tudo em dia</div>
            <p className={s.emptyText}>Não há pedidos esperando aprovação.</p>
          </div>
        ) : (
          pending.map((r) => (
            <article key={r.id} className={s.card}>
              <div className={s.cardTop}>
                <div className={s.cardMain}>
                  <div className={s.titleRow}>
                    <h3 className={s.title}>{r.description}</h3>
                    <StatusChip status="em_aprovacao" />
                  </div>
                  <Meta r={r} />
                </div>
                <div className={s.amount}>{formatBRL(r.amount_brl)}</div>
              </div>
              <p className={s.why}>
                <strong>Justificativa:</strong> {r.notes ?? 'Nenhuma justificativa informada.'}
              </p>

              {isAdmin && rejectingId !== r.id && (
                <div className={s.actions}>
                  <Button loading={busyId === r.id} onClick={() => void doApprove(r)}>
                    <Check size={16} aria-hidden="true" />
                    Aprovar
                  </Button>
                  <Button
                    variant="secondary"
                    className={s.rejectBtn}
                    onClick={() => startReject(r.id)}
                  >
                    Recusar…
                  </Button>
                  <Link
                    to={`/e/${ws}/lancamentos/${r.id}`}
                    className="tapLink"
                    style={{ fontWeight: 600 }}
                  >
                    Ver detalhes e anexos
                  </Link>
                </div>
              )}

              {isAdmin && rejectingId === r.id && (
                <div className={s.rejectForm}>
                  <label className={b.label} htmlFor={`motivo-${r.id}`}>
                    Motivo da recusa <span style={{ color: 'var(--err)' }}>(obrigatório)</span>
                  </label>
                  <textarea
                    id={`motivo-${r.id}`}
                    rows={3}
                    maxLength={500}
                    className={`${b.control} ${s.textarea}`}
                    placeholder="Ex.: valor acima do combinado. Peça uma nova cotação."
                    value={reason}
                    aria-invalid={reasonError ? true : undefined}
                    aria-describedby={reasonError ? `motivo-${r.id}-err` : undefined}
                    autoFocus
                    onChange={(e) => {
                      setReason(e.target.value)
                      setReasonError('')
                    }}
                  />
                  {reasonError && (
                    <p id={`motivo-${r.id}-err`} role="alert" className={b.error}>
                      {reasonError}
                    </p>
                  )}
                  <div className={s.actions}>
                    <Button
                      variant="danger"
                      loading={busyId === r.id}
                      onClick={() => void doReject(r)}
                    >
                      Confirmar recusa
                    </Button>
                    <Button variant="secondary" onClick={() => setRejectingId(null)}>
                      Voltar
                    </Button>
                  </div>
                </div>
              )}

              {!isAdmin && (
                <div className={s.actions}>
                  <Link to={`/e/${ws}/lancamentos/${r.id}`} style={{ fontWeight: 600 }}>
                    Ver detalhes
                  </Link>
                </div>
              )}
            </article>
          ))
        )}
      </section>

      {rejected.length > 0 && (
        <section aria-labelledby="rej-t" className={s.section}>
          <h2 id="rej-t" className={s.h2}>
            Recusados aguardando ajuste
          </h2>
          {rejected.map((r) => (
            <article key={r.id} className={s.card}>
              <div className={s.cardTop}>
                <div className={s.cardMain}>
                  <div className={s.titleRow}>
                    <h3 className={s.title}>{r.description}</h3>
                    <StatusChip status="recusado" />
                  </div>
                  <Meta r={r} />
                </div>
                <div className={s.amount}>{formatBRL(r.amount_brl)}</div>
              </div>
              {r.rejection_reason && (
                <p className={s.reasonBox}>
                  <strong>Motivo da recusa:</strong> {r.rejection_reason}
                </p>
              )}
              {!current.archived && (current.role === 'admin' || r.created_by === user.id) && (
                <div className={s.actions}>
                  <Link to={`/e/${ws}/lancamentos/${r.id}`} className={`${b.btn} ${b.secondary}`}>
                    Ajustar
                  </Link>
                  <Button loading={busyId === r.id} onClick={() => void doResubmit(r)}>
                    Reenviar
                  </Button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {current.role === 'admin' && (
        <section aria-labelledby="hist-t" className={s.history}>
          <div className={s.historyHead}>
            <h2 id="hist-t" className={s.h2}>
              Histórico recente
            </h2>
            <p className={s.historySub}>Quem decidiu, quando e por quê. Não dá para apagar.</p>
          </div>
          {decisions.isPending ? (
            <div style={{ padding: '0 24px 24px' }}>
              <Skeleton height={48} />
            </div>
          ) : decisions.isError ? (
            <p role="alert" className={b.error} style={{ padding: '0 24px 24px' }}>
              {friendlyError(decisions.error)}
            </p>
          ) : decisions.data.length === 0 ? (
            <p className={s.sub} style={{ padding: '0 24px 24px' }}>
              Nenhuma decisão ainda.
            </p>
          ) : (
            <DecisionsTable items={decisions.data} />
          )}
        </section>
      )}
    </>
  )
}

function DecisionsTable({ items }: { items: Decision[] }) {
  return (
    <div
      className={s.tableWrap}
      tabIndex={0}
      role="region"
      aria-label="Tabela com rolagem horizontal"
    >
      <table className={`${s.table} rtable`}>
        <caption className="sr-only">Decisões de aprovação recentes</caption>
        <thead>
          <tr>
            <th scope="col">Quando</th>
            <th scope="col">Lançamento</th>
            <th scope="col">Decisão</th>
            <th scope="col">Por</th>
            <th scope="col">Valor</th>
          </tr>
        </thead>
        <tbody>
          {items.map((d) => (
            <tr key={d.id}>
              <td className={s.when} data-label="Quando">
                {formatWhen(d.at)}
              </td>
              <td data-label="">
                <div className={s.strong}>{d.title}</div>
                {d.reason && <div className={s.sub}>Motivo: {d.reason}</div>}
              </td>
              <td data-label="Decisão">
                <StatusChip
                  status={d.decision === 'aprovado' ? 'pago' : 'recusado'}
                  label={d.decision === 'aprovado' ? 'Aprovado' : 'Recusado'}
                />
              </td>
              <td data-label="Por">{d.who}</td>
              <td className={s.num} data-label="Valor">
                {d.amount === null ? '—' : formatBRL(d.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
