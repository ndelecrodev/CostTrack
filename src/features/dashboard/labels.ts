import type { PeriodPreset } from '@/lib/dates'

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** "2026-07-01" -> "Jul" (or "Jul/26" when the chart crosses years). The running month is marked as partial. */
export function monthLabel(
  iso: string,
  opts: { showYear: boolean; now?: Date } = { showYear: false },
): string {
  const y = Number(iso.slice(0, 4))
  const m = Number(iso.slice(5, 7))
  const now = opts.now ?? new Date()
  const base = MONTHS[m - 1] ?? iso
  const label = opts.showYear ? `${base}/${String(y).slice(2)}` : base
  return y === now.getFullYear() && m === now.getMonth() + 1 ? `${label} (parcial)` : label
}

export function spansYears(months: { month: string }[]): boolean {
  const years = new Set(months.map((m) => m.month.slice(0, 4)))
  return years.size > 1
}

/** "agora", "há 1 min", "há 3 h" */
export function formatAgo(updatedAt: number, now: number = Date.now()): string {
  const min = Math.floor((now - updatedAt) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  return `há ${Math.floor(min / 60)} h`
}

export const DASHBOARD_PERIODS: Exclude<PeriodPreset, 'todos'>[] = ['mes', '3m', 'ano']
