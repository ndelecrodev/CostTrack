import { PERIOD_LABEL, periodRange } from '@/lib/dates'
import type { ListParams } from '@/features/expenses/filters'
import type { ExportScope } from './collect'

interface ProjectOption {
  id: string
  name: string
}

/** The period/project the list is filtered by, as the date range the summary sheets need. */
export function exportScopeFor(
  params: ListParams,
  projects: ProjectOption[] | undefined,
): ExportScope {
  const { from, to } = periodRange(params.period)
  return {
    from,
    to,
    project: params.project,
    projectLabel: projects?.find((p) => p.id === params.project)?.name ?? 'Todos os projetos',
  }
}

/** "Todos os projetos · Este mês · busca “vercel”" */
export function scopeText(params: ListParams, projects: ProjectOption[] | undefined): string {
  const parts = [
    projects?.find((p) => p.id === params.project)?.name ?? 'Todos os projetos',
    PERIOD_LABEL[params.period],
  ]
  if (params.status) parts.push(`status ${params.status.replace('_', ' ')}`)
  if (params.q) parts.push(`busca “${params.q}”`)
  return parts.join(' · ')
}
