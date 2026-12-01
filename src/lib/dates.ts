/** Dates travel as "YYYY-MM-DD" strings (no time zone), exactly like the database `date` type. */
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

export function isISODate(value: string): boolean {
  const m = ISO.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

/** "2026-12-01" -> "01/12/2026". Returns an empty string for null/invalid values. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  const m = ISO.exec(value)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Today in the browser's local calendar as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "jul – dez 2026", "nov 2026 – fev 2027", "a partir de jul 2026" or "" for open projects. */
export function formatPeriod(start: string | null, end: string | null): string {
  const parse = (v: string | null) => {
    const m = v ? ISO.exec(v) : null
    return m ? { y: m[1] ?? '', mo: MONTHS[Number(m[2]) - 1] ?? '' } : null
  }
  const a = parse(start)
  const b = parse(end)
  if (a && b) return a.y === b.y ? `${a.mo} – ${b.mo} ${a.y}` : `${a.mo} ${a.y} – ${b.mo} ${b.y}`
  if (a) return `a partir de ${a.mo} ${a.y}`
  if (b) return `até ${b.mo} ${b.y}`
  return ''
}

export type PeriodPreset = 'todos' | 'mes' | '3m' | 'ano'

export const PERIOD_LABEL: Record<PeriodPreset, string> = {
  todos: 'Todo o período',
  mes: 'Este mês',
  '3m': 'Últimos 3 meses',
  ano: 'Este ano',
}

/** Inclusive date range for a preset; `null` bounds mean "no limit". */
export function periodRange(
  preset: PeriodPreset,
  now: Date = new Date(),
): { from: string | null; to: string | null } {
  const y = now.getFullYear()
  const m = now.getMonth()
  if (preset === 'mes') {
    const last = new Date(y, m + 1, 0).getDate()
    return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(last)}` }
  }
  if (preset === '3m') {
    const start = new Date(y, m - 2, 1)
    return { from: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-01`, to: todayISO(now) }
  }
  if (preset === 'ano') return { from: `${y}-01-01`, to: `${y}-12-31` }
  return { from: null, to: null }
}
