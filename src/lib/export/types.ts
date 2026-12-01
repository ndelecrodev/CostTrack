/** Money travels as exact decimal strings from the database; the workbook converts only at the last step. */
export type Money = string | number

export interface ExportKpis {
  orcamento: Money
  realizado: Money
  aPagar: Money
  saldo: Money
}

export interface ExportBreakdownRow {
  name: string
  orcamento: Money
  realizado: Money
  aPagar: Money
}

export interface ExportMonthRow {
  label: string
  realizado: Money
  aPagar: Money
}

export type ExportStatus = 'Pago' | 'A pagar' | 'Atrasado' | 'Em aprovação' | 'Recusado'

export interface ExportExpenseRow {
  /** ISO dates (YYYY-MM-DD) so the file holds real Excel dates. */
  date: string
  description: string
  vendor: string
  project: string
  category: string
  status: ExportStatus
  dueDate: string | null
  paidOn: string | null
  currency: string
  amountOriginal: Money
  fxRate: Money | null
  amountBrl: Money
  createdBy: string
  /** Temporary signed link, only when the person asked for receipt links. */
  receiptUrl?: string
}

export interface ReportData {
  workspaceName: string
  generatedBy: string
  generatedAt: Date
  /** "01/07/2026 a 31/12/2026" */
  periodLabel: string
  projectLabel: string
  /** Realized share (0-100) that turns bars orange. */
  alertPct: number
  kpis: ExportKpis
  projects: ExportBreakdownRow[]
  categories: ExportBreakdownRow[]
  months: ExportMonthRow[]
  expenses: ExportExpenseRow[]
}

export interface WorkbookOptions {
  includeSummary: boolean
  /** "Por projeto", "Por categoria" and "Mês a mês" sheets. */
  includeBreakdowns: boolean
  includeReceiptLinks: boolean
  /** Sheet that opens first. */
  activeSheet?: 'Resumo' | 'Lançamentos' | 'Por projeto' | 'Por categoria' | 'Mês a mês'
  /** PNG (base64, no prefix) of the monthly chart for the Resumo sheet. */
  chartPng?: string
}

export interface PortfolioSpaceRow {
  name: string
  role: string
  orcamento: Money
  realizado: Money
  aPagar: Money
  atrasados: number
  emAprovacao: number
  projetos: number
}

export interface PortfolioData {
  generatedBy: string
  generatedAt: Date
  periodLabel: string
  alertPct: number
  spaces: PortfolioSpaceRow[]
}
