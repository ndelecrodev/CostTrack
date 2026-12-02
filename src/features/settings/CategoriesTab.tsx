import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Button, IconButton } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { Field } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { StatusChip } from '@/components/StatusChip'
import { Switch } from '@/components/Switch'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { count } from '@/lib/plural'
import type { Category } from './api'
import { useCategories, useSaveCategory } from './hooks'
import s from './settings.module.css'

interface Editing {
  id: string | null
  name: string
  active: boolean
}

export function CategoriesTab({ ws }: { ws: string }) {
  const q = useCategories(ws)
  const save = useSaveCategory(ws)
  const toast = useToast()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [error, setError] = useState('')

  function open(c: Category | null) {
    setError('')
    setEditing(
      c ? { id: c.id, name: c.name, active: c.active } : { id: null, name: '', active: true },
    )
  }

  async function submit() {
    if (!editing) return
    const name = editing.name.trim()
    if (name.length < 2 || name.length > 60) {
      setError('Use de 2 a 60 caracteres.')
      return
    }
    const dup = (q.data ?? []).some(
      (c) => c.id !== editing.id && c.name.toLowerCase() === name.toLowerCase(),
    )
    if (dup) {
      setError('Já existe uma categoria com esse nome.')
      return
    }
    try {
      await save.mutateAsync({ id: editing.id, name, active: editing.active })
      toast.show(editing.id ? 'Categoria atualizada.' : 'Categoria criada.')
      setEditing(null)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const rows = q.data ?? []
  return (
    <section className={s.panel} aria-label="Categorias">
      <div className={s.panelHead}>
        <span className={s.dim}>{count(rows.length, 'categoria', 'categorias')}</span>
        <Button onClick={() => open(null)}>
          <Plus size={16} aria-hidden="true" />
          Nova categoria
        </Button>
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
            <caption className="sr-only">Categorias</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col" className={s.num}>
                  Lançamentos
                </th>
                <th scope="col">Situação</th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td data-label="">{c.name}</td>
                  <td className={s.num} data-label="Lançamentos">
                    {c.expenses}
                  </td>
                  <td data-label="Situação">
                    {c.active ? (
                      <StatusChip status="pago" label="Ativa" />
                    ) : (
                      <StatusChip status="a_pagar" label="Inativa" />
                    )}
                  </td>
                  <td data-label="">
                    <IconButton label={`Editar ${c.name}`} onClick={() => open(c)}>
                      <Pencil size={18} aria-hidden="true" />
                    </IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={s.note}>
        Categorias com lançamentos não podem ser excluídas, só desativadas. Elas continuam nos
        relatórios, mas deixam de aparecer ao criar um lançamento.
      </p>

      <Dialog
        open={editing !== null}
        title={editing?.id ? 'Editar categoria' : 'Nova categoria'}
        onClose={() => setEditing(null)}
        onConfirm={() => void submit()}
        confirmLabel="Salvar"
        loading={save.isPending}
      >
        {editing && (
          <div style={{ display: 'grid', gap: 16 }}>
            <Field
              label="Nome"
              value={editing.name}
              maxLength={60}
              error={error}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
            {editing.id && (
              <Switch
                label="Categoria ativa"
                checked={editing.active}
                onChange={(active) => setEditing({ ...editing, active })}
              />
            )}
          </div>
        )}
      </Dialog>
    </section>
  )
}
