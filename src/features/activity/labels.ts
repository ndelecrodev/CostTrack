import { dateStamp, saveBlob, slug } from '@/lib/export/files'
import { csvBlob, type CsvCell } from '@/lib/export/csv'
import { todayISO } from '@/lib/dates'
import type { ActivityRow } from './api'

export type ActivityPeriod = '7d' | '30d' | 'ano' | 'todos'

export const PERIOD_OPTIONS: { id: ActivityPeriod; label: string }[] = [
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '7d', label: 'Últimos 7 dias' },
  { id: 'ano', label: 'Este ano' },
  { id: 'todos', label: 'Todo o período' },
]

export const ACTIONS = ['Criou', 'Editou', 'Aprovou', 'Recusou', 'Excluiu', 'Entrou'] as const

const ENTITY_LABEL: Record<string, string> = {
  expenses: 'Lançamento',
  projects: 'Projeto',
  categories: 'Categoria',
  vendors: 'Fornecedor',
  workspace_members: 'Equipe',
  workspace_settings: 'Preferências',
  workspaces: 'Espaço',
  profiles: 'Perfil',
}

export function entityLabel(entity: string): string {
  return ENTITY_LABEL[entity] ?? entity
}

const iso = (d: Date) => todayISO(d)

/** Inclusive ISO date range for the preset; empty strings mean no limit. */
export function periodDates(
  p: ActivityPeriod,
  now: Date = new Date(),
): { from: string; to: string } {
  if (p === 'todos') return { from: '', to: '' }
  if (p === 'ano') return { from: `${now.getFullYear()}-01-01`, to: iso(now) }
  const back = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (p === '7d' ? 6 : 29))
  return { from: iso(back), to: iso(now) }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "27/11/2026 18:40" */
export function formatDateTime(isoText: string): string {
  const d = new Date(isoText)
  if (Number.isNaN(d.getTime())) return ''
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Rows for the CSV file: header first. Text is formula-guarded by the CSV writer. */
export function activityCsvRows(rows: ActivityRow[]): CsvCell[][] {
  return [
    ['Quando', 'Quem', 'Ação', 'Item', 'Detalhe'],
    ...rows.map((r) => [
      formatDateTime(r.at),
      r.actor_name,
      r.action,
      entityLabel(r.entity),
      r.summary,
    ]),
  ]
}

export function activityFileName(workspace: string, now: Date = new Date()): string {
  return `atividade_${slug(workspace)}_${dateStamp(now)}.csv`
}

export function downloadActivity(rows: ActivityRow[], workspace: string): void {
  saveBlob(csvBlob(activityCsvRows(rows)), activityFileName(workspace))
}
