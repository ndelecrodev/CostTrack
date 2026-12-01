import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Download, Info, Plus, Receipt } from 'lucide-react'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { EmptyState } from '@/components/EmptyState'
import type { MenuItem } from '@/components/Menu'
import { Pagination } from '@/components/Pagination'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { formatBRL, sumMoney } from '@/lib/money'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import type { ExpenseRow } from './api'
import { ExpenseFilters } from './ExpenseFilters'
import { ExpenseFormDrawer } from './ExpenseFormDrawer'
import { ExpenseList } from './ExpenseList'
import {
  DEFAULT_PARAMS,
  PAGE_SIZES,
  hasActiveFilters,
  parseParams,
  toSearchParams,
  type ListParams,
  type SortKey,
} from './filters'
import {
  useDeleteExpenses,
  useExpenseList,
  useLookups,
  useRestoreExpenses,
  useSetPaid,
} from './hooks'
import { canCreate, canDelete, canEdit, canMarkPaid } from './permissions'
import { ReceiptDialog } from './ReceiptDialog'
import { ExportDialog } from '@/features/reports/ExportDialog'
import { exportScopeFor, scopeText } from '@/features/reports/scope'
import s from './expenses.module.css'

const EMPTY_SET: ReadonlySet<string> = new Set()

export type ExpensesMode = 'list' | 'new' | 'edit' | 'receipt'

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  )
}

export function ExpensesPage({ mode = 'list' }: { mode?: ExpensesMode }) {
  const { current, user } = useWorkspace()
  const ws = current.id
  const { id: routeId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const params = useMemo(() => parseParams(searchParams), [searchParams])
  const search = searchParams.toString() ? `?${searchParams.toString()}` : ''
  const searchRef = useRef<HTMLInputElement>(null)

  const actor = useMemo(
    () => ({ role: current.role, userId: user.id, archived: current.archived }),
    [current.role, current.archived, user.id],
  )
  const mayCreate = canCreate(actor)
  const selectable = current.role !== 'leitor' && !current.archived

  const list = useExpenseList(ws, params)
  const lookups = useLookups(ws)
  const setPaid = useSetPaid(ws)
  const del = useDeleteExpenses(ws)
  const restore = useRestoreExpenses(ws)

  // The selection belongs to one workspace + filter set; changing either empties it (derived, no effect).
  const scope = ws + search
  const [sel, setSel] = useState<{ scope: string; ids: ReadonlySet<string> }>({
    scope,
    ids: EMPTY_SET,
  })
  const selected = sel.scope === scope ? sel.ids : EMPTY_SET
  const setSelected = (
    v: ReadonlySet<string> | ((p: ReadonlySet<string>) => ReadonlySet<string>),
  ) =>
    setSel((s) => {
      const prev = s.scope === scope ? s.ids : EMPTY_SET
      return { scope, ids: typeof v === 'function' ? v(prev) : v }
    })
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null)
  const [exportScope, setExportScope] = useState<'filter' | 'selected' | null>(null)

  const rows = useMemo(() => list.data?.rows ?? [], [list.data])
  const total = list.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / params.size))

  const update = useCallback(
    (patch: Partial<ListParams>) => {
      const next = { ...params, ...patch }
      if (!('page' in patch)) next.page = 1
      setSearchParams(toSearchParams(next), { replace: true })
    },
    [params, setSearchParams],
  )

  const clearFilters = useCallback(
    () =>
      setSearchParams(toSearchParams({ ...DEFAULT_PARAMS, size: params.size }), { replace: true }),
    [params.size, setSearchParams],
  )

  const onSort = (key: SortKey) =>
    update(
      params.sort === key
        ? { dir: params.dir === 'asc' ? 'desc' : 'asc' }
        : { sort: key, dir: key === 'data' || key === 'valor' ? 'desc' : 'asc' },
    )

  // Shortcuts: N = new expense, / = focus the search box (never while typing or in a dialog).
  useEffect(() => {
    if (mode !== 'list') return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      if ((e.key === 'n' || e.key === 'N') && mayCreate) {
        e.preventDefault()
        navigate({ pathname: `/e/${ws}/lancamentos/novo`, search })
      } else if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mode, mayCreate, navigate, ws, search])

  const closeOverlay = () => navigate({ pathname: `/e/${ws}/lancamentos`, search })

  /* ------------------------------- actions ------------------------------- */

  async function markPaid(ids: string[], paid: boolean) {
    try {
      const n = await setPaid.mutateAsync({ ids, paid })
      if (n === 0) toast.show('Nenhum lançamento pôde ser alterado.')
      else if (n < ids.length)
        toast.show(`${n} de ${ids.length} atualizados. Os demais não permitem essa ação.`)
      else
        toast.show(
          paid
            ? n === 1
              ? 'Marcado como pago.'
              : `${n} marcados como pagos.`
            : 'Reaberto como a pagar.',
        )
      setSelected(new Set())
    } catch (err) {
      toast.show(friendlyError(err))
    }
  }

  async function confirmDelete() {
    const ids = confirmIds
    if (!ids) return
    try {
      const n = await del.mutateAsync(ids)
      setConfirmIds(null)
      setSelected(new Set())
      if (n === 0) {
        toast.show('Nenhum lançamento pôde ser excluído.')
        return
      }
      toast.show(n === 1 ? 'Lançamento excluído.' : `${n} lançamentos excluídos.`, {
        actionLabel: 'Desfazer',
        duration: 10_000,
        onAction: () => {
          restore.mutateAsync(ids).then(
            () => toast.show('Exclusão desfeita.'),
            (err: unknown) => toast.show(friendlyError(err)),
          )
        },
      })
    } catch (err) {
      setConfirmIds(null)
      toast.show(friendlyError(err))
    }
  }

  const menuFor = (r: ExpenseRow): MenuItem[] => {
    const items: MenuItem[] = []
    const base = `/e/${ws}/lancamentos/${r.id}`
    if (canEdit(actor, r.created_by)) {
      items.push({ label: 'Editar', onSelect: () => navigate({ pathname: base, search }) })
    }
    if (r.receipt_path || canEdit(actor, r.created_by)) {
      items.push({
        label: r.receipt_path ? 'Ver comprovante' : 'Anexar comprovante',
        onSelect: () => navigate({ pathname: `${base}/comprovante`, search }),
      })
    }
    if (canMarkPaid(actor) && r.status === 'pago') {
      items.push({ label: 'Reabrir (a pagar)', onSelect: () => void markPaid([r.id], false) })
    } else if (canMarkPaid(actor) && r.status === 'a_pagar') {
      items.push({ label: 'Marcar como pago', onSelect: () => void markPaid([r.id], true) })
    }
    if (canDelete(actor, r.created_by)) {
      items.push({ label: 'Excluir…', danger: true, onSelect: () => setConfirmIds([r.id]) })
    }
    return items
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () =>
    setSelected((prev) =>
      rows.length > 0 && rows.every((r) => prev.has(r.id))
        ? new Set()
        : new Set(rows.map((r) => r.id)),
    )

  /* -------------------------------- render -------------------------------- */

  const shownTotal = sumMoney(rows.map((r) => r.amount_brl))
  const inApproval = sumMoney(
    rows.filter((r) => r.status === 'em_aprovacao').map((r) => r.amount_brl),
  )
  const selectedCount = selected.size
  const caption = 'Lançamentos do espaço, com os filtros e a ordem escolhidos'

  return (
    <>
      <PageHeader
        title="Lançamentos"
        subtitle="Todos os custos registrados nos projetos"
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Button variant="secondary" onClick={() => setExportScope('filter')}>
              <Download size={16} aria-hidden="true" />
              Exportar
            </Button>
            {mayCreate && (
              <Link
                to={{ pathname: `/e/${ws}/lancamentos/novo`, search }}
                className={`${b.btn} ${b.primary}`}
              >
                <Plus size={16} aria-hidden="true" />
                Novo lançamento
              </Link>
            )}
          </div>
        }
      />

      {current.archived && (
        <div role="note" className={s.archivedNote}>
          <Info size={20} aria-hidden="true" />
          Este espaço está arquivado: dá para consultar, mas ninguém lança custos nele.
        </div>
      )}

      <section className={s.panel} aria-label="Lista de lançamentos">
        <ExpenseFilters
          ref={searchRef}
          params={params}
          lookups={lookups.data}
          onChange={update}
          onClear={clearFilters}
        />

        {selectedCount > 0 && (
          <div role="region" aria-label="Ações para os itens selecionados" className={s.bulk}>
            <strong>
              {selectedCount} {selectedCount === 1 ? 'selecionado' : 'selecionados'}
            </strong>
            <span className={s.bulkActions}>
              <button
                type="button"
                className={s.bulkBtn}
                disabled={setPaid.isPending}
                onClick={() => void markPaid([...selected], true)}
              >
                Marcar como pago
              </button>
              <button
                type="button"
                className={s.bulkBtn}
                onClick={() => setExportScope('selected')}
              >
                Exportar seleção
              </button>
              <button
                type="button"
                className={`${s.bulkBtn} ${s.bulkDanger}`}
                onClick={() => setConfirmIds([...selected])}
              >
                Excluir…
              </button>
              <button type="button" className={s.bulkLink} onClick={() => setSelected(new Set())}>
                Limpar seleção
              </button>
            </span>
          </div>
        )}

        {list.isPending ? (
          <div
            className={s.centerMsg}
            aria-busy="true"
            role="status"
            aria-label="Carregando lançamentos"
          >
            <div style={{ display: 'grid', gap: 12 }}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={48} />
              ))}
            </div>
          </div>
        ) : list.isError ? (
          <div className={s.centerMsg} role="alert">
            <p className={b.error}>{friendlyError(list.error)}</p>
            <Button variant="secondary" onClick={() => void list.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className={s.centerMsg}>
            {hasActiveFilters(params) ? (
              <EmptyState
                icon={<Receipt size={24} />}
                title="Nada encontrado"
                text="Nenhum lançamento combina com os filtros escolhidos."
                action={
                  <Button variant="secondary" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Receipt size={24} />}
                title="Nenhum lançamento ainda"
                text="Os custos registrados nos projetos aparecem aqui, com status, valor e comprovante."
                action={
                  mayCreate ? (
                    <Link to={`/e/${ws}/lancamentos/novo`} className={`${b.btn} ${b.primary}`}>
                      Novo lançamento
                    </Link>
                  ) : undefined
                }
              />
            )}
          </div>
        ) : (
          <ExpenseList
            ws={ws}
            rows={rows}
            params={params}
            selectable={selectable}
            selected={selected}
            onToggle={toggle}
            onToggleAll={toggleAll}
            onSort={onSort}
            menuFor={menuFor}
            caption={caption}
            search={search}
          />
        )}

        {rows.length > 0 && (
          <div className={s.foot}>
            <span className={s.footText} aria-live="polite">
              {rows.length} de {total} lançamentos · total exibido{' '}
              <strong>{formatBRL(shownTotal)}</strong>
              {inApproval.gt(0) && (
                <span className={s.hint}> (inclui {formatBRL(inApproval)} em aprovação)</span>
              )}
              <span className={`${s.hint} ${s.desktopOnly}`}>
                {mayCreate ? ' · atalhos: N novo · / buscar' : ' · atalho: / buscar'}
              </span>
            </span>
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <label className={s.footText}>
                Por página{' '}
                <select
                  className={s.sizeSel}
                  value={params.size}
                  onChange={(e) => update({ size: Number(e.target.value) })}
                >
                  {PAGE_SIZES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <Pagination
                page={params.page}
                totalPages={totalPages}
                onChange={(page) => update({ page })}
              />
            </span>
          </div>
        )}
      </section>

      {exportScope !== null && (
        <ExportDialog
          ctx={{
            ws,
            workspaceName: current.name,
            userName: user.name,
            alertPct: lookups.data?.settings.alert_pct ?? 70,
          }}
          params={params}
          scope={exportScopeFor(params, lookups.data?.projects)}
          scopeText={scopeText(params, lookups.data?.projects)}
          filteredCount={total}
          selectedIds={[...selected]}
          selectedSum={
            selectedCount > 0
              ? sumMoney(rows.filter((r) => selected.has(r.id)).map((r) => r.amount_brl)).toString()
              : null
          }
          defaultScope={exportScope}
          onClose={() => setExportScope(null)}
        />
      )}

      <Dialog
        open={confirmIds !== null}
        title={
          confirmIds && confirmIds.length > 1
            ? `Excluir ${confirmIds.length} lançamentos?`
            : 'Excluir este lançamento?'
        }
        onClose={() => setConfirmIds(null)}
        onConfirm={() => void confirmDelete()}
        confirmLabel="Excluir"
        danger
        loading={del.isPending}
      >
        Eles saem das listas e dos totais. Logo depois de excluir você pode desfazer.
      </Dialog>

      {(mode === 'new' || mode === 'edit') && (
        <ExpenseFormDrawer
          key={`${mode}-${routeId ?? 'novo'}`}
          ws={ws}
          expenseId={mode === 'edit' ? routeId : undefined}
          lookups={lookups.data}
          lookupsError={lookups.isError}
          actor={actor}
          onClose={closeOverlay}
        />
      )}
      {mode === 'receipt' && routeId && (
        <ReceiptDialog ws={ws} expenseId={routeId} actor={actor} onClose={closeOverlay} />
      )}
    </>
  )
}
