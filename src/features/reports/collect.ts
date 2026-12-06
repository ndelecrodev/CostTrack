import Decimal from 'decimal.js'
import { formatDate } from '@/lib/dates'
import { csvBlob } from '@/lib/export/csv'
import { buildReportWorkbook, workbookToBlob } from '@/lib/export/excel'
import { renderMonthlyChartPng } from '@/lib/export/chartImage'
import { csvFileName, pdfFileName, saveBlob, xlsxFileName } from '@/lib/export/files'
import type { PdfOptions } from '@/lib/export/pdf'
import type { ExportExpenseRow, ReportData, WorkbookOptions } from '@/lib/export/types'
import {
  fetchByCategory,
  fetchByMonth,
  fetchByProject,
  fetchKpis,
  type DashboardFilter,
} from '@/features/dashboard/api'
import { monthLabel, spansYears } from '@/features/dashboard/labels'
import {
  fetchExpensesByIds,
  listExpenses,
  signedReceiptUrls,
  type ExpenseRow,
} from '@/features/expenses/api'
import { DEFAULT_PARAMS, type ListParams } from '@/features/expenses/filters'
import { STATUS_LABEL, expensesToCsvRows } from './expenseRows'

/** Safety cap so a mistaken filter cannot freeze the browser. */
export const MAX_EXPORT_ROWS = 50_000
const CHUNK = 1000
/** Receipt links in the file live 7 days. */
export const RECEIPT_LINK_SECONDS = 7 * 24 * 60 * 60
const ALL_FROM = '2000-01-01'
const ALL_TO = '2100-12-31'

export interface ExportContext {
  ws: string
  workspaceName: string
  userName: string
  alertPct: number
}

export interface ExportScope {
  /** null = no lower bound. */
  from: string | null
  to: string | null
  /** Empty string = every project. */
  project: string
  projectLabel: string
}

export type Progress = (done: number, total: number) => void

export class ExportTooLargeError extends Error {
  constructor(public readonly total: number) {
    super(`Export has ${total} rows`)
  }
}

/** Pages through the whole filtered list (not just the visible page). */
export async function fetchAllExpenses(
  ws: string,
  params: ListParams,
  onProgress?: Progress,
): Promise<ExpenseRow[]> {
  const out: ExpenseRow[] = []
  let total = Infinity
  for (let page = 1; out.length < total; page++) {
    const res = await listExpenses(ws, { ...params, page, size: CHUNK })
    total = res.total
    if (total > MAX_EXPORT_ROWS) throw new ExportTooLargeError(total)
    out.push(...res.rows)
    onProgress?.(out.length, total)
    if (res.rows.length === 0) break
  }
  return out
}

/** "Contas a pagar": what is payable or overdue, ordered by due date (rows without one last). */
export async function fetchPayables(
  ws: string,
  scope: ExportScope,
  onProgress?: Progress,
): Promise<ExpenseRow[]> {
  const base: ListParams = {
    ...DEFAULT_PARAMS,
    project: scope.project,
    dateFrom: scope.from,
    dateTo: scope.to,
  }
  const [open, late] = await Promise.all([
    fetchAllExpenses(ws, { ...base, status: 'a_pagar' }),
    fetchAllExpenses(ws, { ...base, status: 'atrasado' }),
  ])
  const all = [...late, ...open]
  onProgress?.(all.length, all.length)
  return all.sort((a, b) => (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31'))
}

export async function fetchSelected(ws: string, ids: string[]): Promise<ExpenseRow[]> {
  const rows = await fetchExpensesByIds(ws, ids)
  const order = new Map(ids.map((id, i) => [id, i]))
  return rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}

export function periodLabel(scope: Pick<ExportScope, 'from' | 'to'>): string {
  if (scope.from && scope.to) return `${formatDate(scope.from)} a ${formatDate(scope.to)}`
  if (scope.from) return `a partir de ${formatDate(scope.from)}`
  if (scope.to) return `até ${formatDate(scope.to)}`
  return 'Todo o período'
}

function toExportRow(r: ExpenseRow, links: Record<string, string>): ExportExpenseRow {
  return {
    date: r.occurred_on,
    description: r.description,
    vendor: r.vendor_name ?? '',
    project: r.project_name,
    category: r.category_name,
    status: STATUS_LABEL[r.status_display] as ExportExpenseRow['status'],
    dueDate: r.due_date,
    paidOn: r.paid_on,
    currency: r.currency,
    amountOriginal: r.amount_original,
    fxRate: r.fx_rate,
    amountBrl: r.amount_brl,
    createdBy: r.created_by_name ?? '',
    receiptUrl: r.receipt_path ? links[r.receipt_path] : undefined,
  }
}

/** Totals come from the database functions; the file only lays them out. */
export async function collectReportData(
  ctx: ExportContext,
  scope: ExportScope,
  expenses: ExpenseRow[],
  receiptLinks: boolean,
): Promise<ReportData> {
  const filter: DashboardFilter = {
    from: scope.from ?? ALL_FROM,
    to: scope.to ?? ALL_TO,
    project: scope.project,
  }
  const [kpis, projects, categories, months, links] = await Promise.all([
    fetchKpis(ctx.ws, filter),
    fetchByProject(ctx.ws, filter),
    fetchByCategory(ctx.ws, filter),
    fetchByMonth(ctx.ws, filter),
    receiptLinks
      ? signedReceiptUrls(
          [...new Set(expenses.map((e) => e.receipt_path).filter((p): p is string => p !== null))],
          RECEIPT_LINK_SECONDS,
        )
      : Promise.resolve({} as Record<string, string>),
  ])
  const showYear = spansYears(months)
  return {
    workspaceName: ctx.workspaceName,
    generatedBy: ctx.userName,
    generatedAt: new Date(),
    periodLabel: periodLabel(scope),
    projectLabel: scope.projectLabel,
    alertPct: ctx.alertPct,
    kpis: {
      orcamento: kpis.orcamento,
      realizado: kpis.realizado,
      aPagar: kpis.a_pagar,
      saldo: kpis.saldo,
    },
    projects: projects.map((p) => ({
      name: p.project_name,
      orcamento: p.orcamento,
      realizado: p.realizado,
      aPagar: p.a_pagar,
    })),
    categories: categories
      .filter((c) => Number(c.orcamento) > 0 || Number(c.realizado) > 0 || Number(c.a_pagar) > 0)
      .map((c) => ({
        name: c.category_name,
        orcamento: c.orcamento,
        realizado: c.realizado,
        aPagar: c.a_pagar,
      })),
    months: months.map((m) => ({
      label: monthLabel(m.month, { showYear }),
      realizado: m.realizado,
      aPagar: m.a_pagar,
    })),
    expenses: expenses.map((e) => toExportRow(e, links)),
  }
}

export async function downloadExcel(
  ctx: ExportContext,
  scope: ExportScope,
  expenses: ExpenseRow[],
  options: Omit<WorkbookOptions, 'chartPng'>,
): Promise<{ fileName: string; rows: number }> {
  const data = await collectReportData(ctx, scope, expenses, options.includeReceiptLinks)
  const chartPng = options.includeSummary
    ? renderMonthlyChartPng(
        data.months.map((m) => ({
          label: m.label,
          realizado: new Decimal(m.realizado).toNumber(),
          aPagar: new Decimal(m.aPagar).toNumber(),
        })),
      )
    : null
  const wb = await buildReportWorkbook(data, { ...options, chartPng: chartPng ?? undefined })
  const fileName = xlsxFileName(ctx.workspaceName)
  saveBlob(await workbookToBlob(wb), fileName)
  return { fileName, rows: expenses.length }
}

export function downloadCsv(
  ctx: ExportContext,
  expenses: ExpenseRow[],
): { fileName: string; rows: number } {
  const fileName = csvFileName(ctx.workspaceName)
  saveBlob(csvBlob(expensesToCsvRows(expenses)), fileName)
  return { fileName, rows: expenses.length }
}

/** The PDF library is only fetched when someone asks for a PDF. */
export async function downloadPdf(
  ctx: ExportContext,
  scope: ExportScope,
  expenses: ExpenseRow[],
  options: PdfOptions,
): Promise<{ fileName: string; rows: number }> {
  const data = await collectReportData(ctx, scope, expenses, false)
  const { buildReportPdf } = await import('@/lib/export/pdf')
  const fileName = pdfFileName(ctx.workspaceName)
  saveBlob(await buildReportPdf(data, options), fileName)
  return { fileName, rows: expenses.length }
}
