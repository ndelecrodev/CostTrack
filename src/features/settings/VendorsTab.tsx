import { Button } from '@/components/Button'
import { Skeleton } from '@/components/Skeleton'
import b from '@/components/ui.module.css'
import { periodRange } from '@/lib/dates'
import { friendlyError } from '@/lib/errors'
import { count } from '@/lib/plural'
import { formatBRL } from '@/lib/money'
import { useVendors } from './hooks'
import s from './settings.module.css'

export function VendorsTab({ ws }: { ws: string }) {
  const { from, to } = periodRange('ano')
  const q = useVendors(ws, from ?? '', to ?? '')
  const rows = q.data?.rows ?? []
  return (
    <section className={s.panel} aria-label="Fornecedores">
      <div className={s.panelHead}>
        <span className={s.dim}>
          {count(rows.length, 'fornecedor', 'fornecedores')} · totais do ano
        </span>
      </div>
      {q.isPending ? (
        <div
          style={{ padding: 24, display: 'grid', gap: 12 }}
          role="status"
          aria-label="Carregando"
        >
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
      ) : (
        <div
          className={s.tableWrap}
          tabIndex={0}
          role="region"
          aria-label="Tabela com rolagem horizontal"
        >
          <table className={`${s.table} rtable`}>
            <caption className="sr-only">Fornecedores</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Moeda</th>
                <th scope="col" className={s.num}>
                  Lançamentos
                </th>
                <th scope="col" className={s.num}>
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id}>
                  <td data-label="">{v.name}</td>
                  <td data-label="Moeda">{v.currency}</td>
                  <td className={s.num} data-label="Lançamentos">
                    {v.expenses}
                  </td>
                  <td className={s.num} data-label="Total">
                    {formatBRL(v.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={s.note}>
        Fornecedores são criados ao registrar um lançamento.
        {q.data?.truncated
          ? ' Os totais consideram apenas os primeiros 5.000 lançamentos do ano.'
          : ''}
      </p>
    </section>
  )
}
