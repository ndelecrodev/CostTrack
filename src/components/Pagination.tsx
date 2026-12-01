import s from './ui.module.css'

/** Page numbers to show: first, last and a window around the current page, with `null` as an ellipsis. */
export function pageWindow(page: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = new Set<number>([1, total, page - 1, page, page + 1])
  const pages = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out: (number | null)[] = []
  pages.forEach((p, i) => {
    const prev = pages[i - 1]
    if (prev !== undefined && p - prev > 1) out.push(null)
    out.push(p)
  })
  return out
}

interface PaginationProps {
  page: number
  totalPages: number
  onChange: (page: number) => void
}

export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Paginação" className={s.pager}>
      <button
        type="button"
        className={s.pagerBtn}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Anterior
      </button>
      {pageWindow(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden="true" className={s.pagerGap}>
            …
          </span>
        ) : p === page ? (
          <span key={p} aria-current="page" className={s.pagerCurrent}>
            {p}
          </span>
        ) : (
          <button
            key={p}
            type="button"
            className={s.pagerNum}
            aria-label={`Página ${p}`}
            onClick={() => onChange(p)}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className={s.pagerBtn}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Próxima
      </button>
    </nav>
  )
}
