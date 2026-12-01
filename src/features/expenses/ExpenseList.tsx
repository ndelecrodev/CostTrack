import { Link } from 'react-router-dom'
import { MoreHorizontal } from 'lucide-react'
import { Menu, type MenuItem } from '@/components/Menu'
import { StatusChip } from '@/components/StatusChip'
import { formatDate } from '@/lib/dates'
import { formatBRL, formatInputMoney } from '@/lib/money'
import type { ExpenseRow } from './api'
import type { ListParams, SortKey } from './filters'
import s from './expenses.module.css'

interface Props {
  ws: string
  rows: ExpenseRow[]
  params: ListParams
  /** Checkboxes are only shown to people who can act on the selection. */
  selectable: boolean
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: () => void
  onSort: (key: SortKey) => void
  menuFor: (row: ExpenseRow) => MenuItem[]
  caption: string
  /** Current query string (with "?"), kept when opening a row so closing it returns to the same filters. */
  search: string
}

function vendorLine(r: ExpenseRow): string {
  const parts: string[] = []
  if (r.vendor_name) parts.push(r.vendor_name)
  if (r.recurrence === 'monthly') parts.push('mensal')
  if (r.recurrence === 'yearly') parts.push('anual')
  if (r.recurrence === 'installments' && r.installment_number && r.installments_total) {
    parts.push(`parcela ${r.installment_number}/${r.installments_total}`)
  }
  if (r.currency === 'USD') parts.push(`US$ ${formatInputMoney(r.amount_original)}`)
  return parts.join(' · ')
}

const COLUMNS: { key: SortKey; label: string; right?: boolean }[] = [
  { key: 'data', label: 'Data' },
  { key: 'descricao', label: 'Descrição' },
  { key: 'projeto', label: 'Projeto' },
  { key: 'categoria', label: 'Categoria' },
  { key: 'status', label: 'Status' },
  { key: 'valor', label: 'Valor', right: true },
]

export function ExpenseList({
  ws,
  rows,
  params,
  selectable,
  selected,
  onToggle,
  onToggleAll,
  onSort,
  menuFor,
  caption,
  search,
}: Props) {
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const sortAttr = (key: SortKey) =>
    params.sort === key ? (params.dir === 'asc' ? 'ascending' : 'descending') : 'none'

  return (
    <>
      <div
        className={s.tableWrap}
        tabIndex={0}
        role="region"
        aria-label="Tabela com rolagem horizontal"
      >
        <table className={s.table}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {selectable && (
                <th scope="col" className={s.checkCell}>
                  <label className={s.checkLabel}>
                    <span className="sr-only">Selecionar todos</span>
                    <input type="checkbox" checked={allSelected} onChange={onToggleAll} />
                  </label>
                </th>
              )}
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={sortAttr(c.key)}
                  className={c.right ? s.right : undefined}
                >
                  <button
                    type="button"
                    className={s.sortBtn}
                    data-active={params.sort === c.key}
                    onClick={() => onSort(c.key)}
                  >
                    {c.label}
                    {params.sort === c.key && (
                      <span aria-hidden="true">{params.dir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </button>
                </th>
              ))}
              <th scope="col" style={{ width: 64 }}>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const items = menuFor(r)
              return (
                <tr key={r.id} className={selected.has(r.id) ? s.rowSelected : undefined}>
                  {selectable && (
                    <td className={s.checkCell}>
                      <label className={s.checkLabel}>
                        <span className="sr-only">Selecionar {r.description}</span>
                        <input
                          type="checkbox"
                          checked={selected.has(r.id)}
                          onChange={() => onToggle(r.id)}
                        />
                      </label>
                    </td>
                  )}
                  <td className={s.date}>{formatDate(r.occurred_on)}</td>
                  <td>
                    <Link
                      to={{ pathname: `/e/${ws}/lancamentos/${r.id}`, search }}
                      className={s.descLink}
                    >
                      {r.description}
                    </Link>
                    <div className={s.sub}>{vendorLine(r)}</div>
                  </td>
                  <td className={s.dim}>{r.project_name}</td>
                  <td className={s.dim}>{r.category_name}</td>
                  <td>
                    <StatusChip status={r.status_display} />
                  </td>
                  <td className={`${s.right} ${s.num}`}>{formatBRL(r.amount_brl)}</td>
                  <td>
                    {items.length > 0 && (
                      <Menu label={`Ações do lançamento ${r.description}`} items={items}>
                        <MoreHorizontal size={20} aria-hidden="true" />
                      </Menu>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className={s.cards} role="list" aria-label={caption}>
        {rows.map((r) => {
          const items = menuFor(r)
          return (
            <article
              key={r.id}
              role="listitem"
              className={`${s.card} ${selected.has(r.id) ? s.rowSelected : ''}`}
            >
              {selectable && (
                <label className={s.checkLabel}>
                  <span className="sr-only">Selecionar {r.description}</span>
                  <input
                    type="checkbox"
                    checked={selected.has(r.id)}
                    onChange={() => onToggle(r.id)}
                  />
                </label>
              )}
              <div className={s.cardBody}>
                <div className={s.cardTop}>
                  <Link
                    to={{ pathname: `/e/${ws}/lancamentos/${r.id}`, search }}
                    className={s.descLink}
                  >
                    {r.description}
                  </Link>
                  <span className={s.num}>{formatBRL(r.amount_brl)}</span>
                </div>
                <div className={s.sub}>{vendorLine(r)}</div>
                <div className={s.cardMeta}>
                  <StatusChip status={r.status_display} />
                  <span className={s.cardMetaText}>
                    {formatDate(r.occurred_on)} · {r.project_name} · {r.category_name}
                  </span>
                </div>
              </div>
              {items.length > 0 && (
                <Menu label={`Ações do lançamento ${r.description}`} items={items}>
                  <MoreHorizontal size={20} aria-hidden="true" />
                </Menu>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}
