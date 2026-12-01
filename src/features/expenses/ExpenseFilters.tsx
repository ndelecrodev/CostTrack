import { forwardRef, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { PERIOD_LABEL, type PeriodPreset } from '@/lib/dates'
import type { Lookups } from './api'
import { hasActiveFilters, type ListParams } from './filters'
import s from './expenses.module.css'

const STATUS_OPTIONS: { value: ListParams['status']; label: string }[] = [
  { value: '', label: 'Todos os status' },
  { value: 'a_pagar', label: 'A pagar' },
  { value: 'atrasado', label: 'Atrasado' },
  { value: 'pago', label: 'Pago' },
  { value: 'em_aprovacao', label: 'Em aprovação' },
  { value: 'recusado', label: 'Recusado' },
]

interface Props {
  params: ListParams
  lookups: Lookups | undefined
  onChange: (patch: Partial<ListParams>) => void
  onClear: () => void
}

export const ExpenseFilters = forwardRef<HTMLInputElement, Props>(function ExpenseFilters(
  { params, lookups, onChange, onClear },
  searchRef,
) {
  const [q, setQ] = useState(params.q)

  // Keep the box in sync when filters are cleared or the URL changes elsewhere.
  useEffect(() => setQ(params.q), [params.q])

  // Debounce typing so each keystroke does not hit the database.
  useEffect(() => {
    if (q === params.q) return
    const t = window.setTimeout(() => onChange({ q }), 300)
    return () => window.clearTimeout(t)
  }, [q, params.q, onChange])

  return (
    <div className={s.toolbar} role="search">
      <div className={s.searchWrap}>
        <label htmlFor="busca" className="sr-only">
          Buscar lançamentos
        </label>
        <Search size={18} className={s.searchIcon} aria-hidden="true" />
        <input
          id="busca"
          ref={searchRef}
          type="search"
          className={s.search}
          placeholder="Buscar por descrição ou fornecedor"
          maxLength={100}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <select
        aria-label="Projeto"
        className={s.filter}
        value={params.project}
        onChange={(e) => onChange({ project: e.target.value })}
      >
        <option value="">Todos os projetos</option>
        {lookups?.projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      <select
        aria-label="Categoria"
        className={s.filter}
        value={params.category}
        onChange={(e) => onChange({ category: e.target.value })}
      >
        <option value="">Todas as categorias</option>
        {lookups?.categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      <select
        aria-label="Status"
        className={s.filter}
        value={params.status}
        onChange={(e) => onChange({ status: e.target.value as ListParams['status'] })}
      >
        {STATUS_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>

      <select
        aria-label="Período"
        className={s.filter}
        value={params.period}
        onChange={(e) => onChange({ period: e.target.value as PeriodPreset })}
      >
        {(Object.keys(PERIOD_LABEL) as PeriodPreset[]).map((k) => (
          <option key={k} value={k}>
            {PERIOD_LABEL[k]}
          </option>
        ))}
      </select>

      {hasActiveFilters(params) && (
        <button type="button" className={s.clear} onClick={onClear}>
          Limpar filtros
        </button>
      )}
    </div>
  )
})
