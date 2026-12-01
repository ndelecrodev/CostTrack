import type ExcelJS from 'exceljs'
import Decimal from 'decimal.js'
import type {
  ExportBreakdownRow,
  ExportExpenseRow,
  Money,
  PortfolioData,
  ReportData,
  WorkbookOptions,
} from './types'

/** Colors of the light theme: the file is always light, whatever the app theme is. */
const C = {
  navy: 'FF16296B',
  navyText: 'FFC7D2FE',
  headFill: 'FFEEF2FF',
  headText: 'FF1A2F7A',
  line: 'FFE4E7EC',
  lineStrong: 'FFD0D5DD',
  stripe: 'FFF9FAFB',
  totalFill: 'FFF2F4F7',
  text: 'FF101828',
  muted: 'FF667085',
  okFill: 'FFECFDF3',
  okText: 'FF067647',
  warnFill: 'FFFFFAEB',
  warnText: 'FFB54708',
  errFill: 'FFFEF3F2',
  errText: 'FFB42318',
  infoFill: 'FFEEF2FF',
  infoText: 'FF2547C0',
  bar: 'FFC7D2FE',
  barHot: 'FFFEDF89',
} as const

const MONEY_FMT = '"R$ "#,##0.00;[Red]-"R$ "#,##0.00'
const PCT_FMT = '0.0%'
const DATE_FMT = 'dd/mm/yyyy'
const FONT = 'Calibri'

type Sheet = ExcelJS.Worksheet

const num = (v: Money): number => new Decimal(v).toNumber()
const sum = (vs: Money[]): number =>
  vs.reduce<Decimal>((a, v) => a.plus(v), new Decimal(0)).toNumber()

/** ISO date -> a real Excel date at UTC midnight (so the day never shifts with the time zone). */
function toExcelDate(iso: string | null): Date | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null
}

function formatBr(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

const fill = (argb: string): ExcelJS.Fill => ({
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb },
})
const border = (argb: string): Partial<ExcelJS.Borders> => ({
  top: { style: 'thin', color: { argb } },
  left: { style: 'thin', color: { argb } },
  bottom: { style: 'thin', color: { argb } },
  right: { style: 'thin', color: { argb } },
})

const STATUS_STYLE: Record<string, { fill: string; text: string }> = {
  Pago: { fill: C.okFill, text: C.okText },
  'A pagar': { fill: C.warnFill, text: C.warnText },
  Atrasado: { fill: C.errFill, text: C.errText },
  'Em aprovação': { fill: C.infoFill, text: C.infoText },
  Recusado: { fill: C.errFill, text: C.errText },
}

function printSetup(ws: Sheet, titleRow?: string): void {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.3 },
    horizontalCentered: true,
    ...(titleRow ? { printTitlesRow: titleRow } : {}),
  }
  ws.headerFooter = { oddFooter: '&C&"Calibri"&9Página &P de &N' }
}

function styleHeaderRow(row: ExcelJS.Row): void {
  row.height = 22
  row.eachCell((cell) => {
    cell.font = { name: FONT, bold: true, size: 11, color: { argb: C.headText } }
    cell.fill = fill(C.headFill)
    cell.border = border(C.lineStrong)
    cell.alignment = { vertical: 'middle', wrapText: true }
  })
}

/* ------------------------------ Resumo ------------------------------ */

function banner(ws: Sheet, cols: number, title: string, context: string): void {
  const last = String.fromCharCode(64 + cols)
  ws.mergeCells(`A1:${last}1`)
  ws.mergeCells(`A2:${last}2`)
  const t = ws.getCell('A1')
  t.value = title
  t.font = { name: FONT, bold: true, size: 16, color: { argb: 'FFFFFFFF' } }
  t.alignment = { vertical: 'middle', indent: 1 }
  const c = ws.getCell('A2')
  c.value = context
  c.font = { name: FONT, size: 10, color: { argb: C.navyText } }
  c.alignment = { vertical: 'middle', indent: 1, wrapText: true }
  for (let col = 1; col <= cols; col++) {
    ws.getRow(1).getCell(col).fill = fill(C.navy)
    ws.getRow(2).getCell(col).fill = fill(C.navy)
  }
  ws.getRow(1).height = 30
  ws.getRow(2).height = 22
}

/** Table with Orçamento / Realizado / A pagar, Saldo and % usado as formulas, plus a SUM total row. */
function writeBudgetTable(
  ws: Sheet,
  headerRow: number,
  nameHeader: string,
  rows: ExportBreakdownRow[],
  alertPct: number,
): { first: number; last: number; total: number } {
  const header = ws.getRow(headerRow)
  ;[nameHeader, 'Orçamento', 'Realizado', 'A pagar', 'Saldo', '% usado'].forEach((h, i) => {
    header.getCell(i + 1).value = h
  })
  styleHeaderRow(header)
  ;[2, 3, 4, 5].forEach(
    (c) => (header.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' }),
  )

  const first = headerRow + 1
  rows.forEach((r, i) => {
    const n = first + i
    const row = ws.getRow(n)
    row.getCell(1).value = r.name // user text: always a plain string
    row.getCell(2).value = num(r.orcamento)
    row.getCell(3).value = num(r.realizado)
    row.getCell(4).value = num(r.aPagar)
    const saldo = new Decimal(r.orcamento).minus(r.realizado).minus(r.aPagar).toNumber()
    row.getCell(5).value = { formula: `B${n}-C${n}-D${n}`, result: saldo }
    const pct = new Decimal(r.orcamento).isZero()
      ? 0
      : new Decimal(r.realizado).div(r.orcamento).toNumber()
    row.getCell(6).value = { formula: `IF(B${n}=0,0,C${n}/B${n})`, result: pct }
    row.height = 20
    for (let c = 1; c <= 6; c++) {
      const cell = row.getCell(c)
      cell.font = { name: FONT, size: 11, color: { argb: C.text } }
      cell.border = border(C.line)
      cell.alignment = { vertical: 'middle' }
      if (c >= 2 && c <= 5) cell.numFmt = MONEY_FMT
    }
    row.getCell(6).numFmt = PCT_FMT
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'left' }
  })

  const last = first + rows.length - 1
  const total = last + 1
  const t = ws.getRow(total)
  t.height = 22
  t.getCell(1).value = 'Total'
  if (rows.length > 0) {
    ;(['B', 'C', 'D', 'E'] as const).forEach((col, i) => {
      const values = rows.map((r) => {
        if (i === 0) return r.orcamento
        if (i === 1) return r.realizado
        if (i === 2) return r.aPagar
        return new Decimal(r.orcamento).minus(r.realizado).minus(r.aPagar).toString()
      })
      t.getCell(i + 2).value = { formula: `SUM(${col}${first}:${col}${last})`, result: sum(values) }
    })
    const orc = sum(rows.map((r) => r.orcamento))
    const real = sum(rows.map((r) => r.realizado))
    t.getCell(6).value = {
      formula: `IF(B${total}=0,0,C${total}/B${total})`,
      result: orc === 0 ? 0 : real / orc,
    }
  } else {
    ;[2, 3, 4, 5].forEach((c) => (t.getCell(c).value = 0))
    t.getCell(6).value = 0
  }
  for (let c = 1; c <= 6; c++) {
    const cell = t.getCell(c)
    cell.font = { name: FONT, bold: true, size: 11, color: { argb: C.text } }
    cell.fill = fill(C.totalFill)
    cell.border = border(C.lineStrong)
    cell.alignment = { vertical: 'middle' }
    if (c >= 2 && c <= 5) cell.numFmt = MONEY_FMT
  }
  t.getCell(6).numFmt = PCT_FMT
  t.getCell(6).alignment = { vertical: 'middle', horizontal: 'left' }

  if (rows.length > 0) {
    const ref = `F${first}:F${last}`
    ws.addConditionalFormatting({
      ref,
      rules: [
        {
          type: 'expression',
          priority: 1,
          formulae: [`$F${first}>=${alertPct / 100}`],
          style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: C.barHot } } },
        },
        {
          type: 'dataBar',
          priority: 2,
          gradient: false,
          cfvo: [
            { type: 'num', value: 0 },
            { type: 'num', value: 1 },
          ],
          color: { argb: C.bar },
        } as ExcelJS.ConditionalFormattingRule,
      ],
    })
  }
  return { first, last, total }
}

function addSummarySheet(wb: ExcelJS.Workbook, d: ReportData, opts: WorkbookOptions): void {
  const ws = wb.addWorksheet('Resumo', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: C.navy } },
  })
  ws.columns = [
    { width: 34 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 26 },
  ]
  banner(
    ws,
    6,
    `CostTrack · Relatório de custos · ${d.workspaceName}`,
    `Período: ${d.periodLabel} · ${d.projectLabel} · Gerado em ${formatBr(d.generatedAt)} por ${d.generatedBy}`,
  )

  const kpis: [string, Money, string][] = [
    ['Orçamento', d.kpis.orcamento, C.text],
    ['Realizado', d.kpis.realizado, C.text],
    ['A pagar', d.kpis.aPagar, C.warnText],
    ['Saldo', d.kpis.saldo, new Decimal(d.kpis.saldo).isNegative() ? C.errText : C.okText],
  ]
  kpis.forEach(([label, value, color], i) => {
    const l = ws.getRow(4).getCell(i + 1)
    l.value = label.toUpperCase()
    l.font = { name: FONT, size: 9, bold: true, color: { argb: C.muted } }
    l.alignment = { vertical: 'middle', indent: 1 }
    l.fill = fill(C.stripe)
    l.border = border(C.line)
    const v = ws.getRow(5).getCell(i + 1)
    v.value = num(value)
    v.numFmt = MONEY_FMT
    v.font = { name: FONT, size: 16, bold: true, color: { argb: color } }
    v.alignment = { vertical: 'middle', indent: 1 }
    v.fill = fill(C.stripe)
    v.border = border(C.line)
  })
  ws.getRow(4).height = 20
  ws.getRow(5).height = 30

  const title = ws.getCell('A7')
  title.value = 'ORÇAMENTO POR PROJETO'
  title.font = { name: FONT, size: 11, bold: true, color: { argb: C.headText } }
  const table = writeBudgetTable(ws, 8, 'Projeto', d.projects, d.alertPct)

  let next = table.total + 2
  if (opts.chartPng) {
    const t = ws.getCell(`A${next}`)
    t.value = 'GASTO MENSAL'
    t.font = { name: FONT, size: 11, bold: true, color: { argb: C.headText } }
    const id = wb.addImage({ base64: opts.chartPng, extension: 'png' })
    ws.addImage(id, { tl: { col: 0, row: next }, ext: { width: 640, height: 300 } })
    next += 17
  }

  const notes = [
    'Realizado = lançamentos com status Pago. A pagar = lançamentos A pagar e Atrasados. Saldo = orçamento − realizado − a pagar.',
    'Lançamentos Em aprovação não entram em Realizado, A pagar nem Saldo. Valores em reais; dólar convertido pela cotação de cada lançamento.',
    `O indicador de orçamento considera só projetos ativos que se sobrepõem ao período; a tabela mostra o orçamento total de cada projeto. Alerta a partir de ${d.alertPct}%.`,
  ]
  notes.forEach((text, i) => {
    ws.mergeCells(`A${next + i}:F${next + i}`)
    const c = ws.getCell(`A${next + i}`)
    c.value = text
    c.font = { name: FONT, size: 9, italic: true, color: { argb: C.muted } }
    c.alignment = { wrapText: true, vertical: 'top' }
    ws.getRow(next + i).height = 26
  })
  printSetup(ws)
}

/* ---------------------------- Lançamentos ---------------------------- */

const EXPENSE_HEADERS = [
  'Data',
  'Descrição',
  'Fornecedor',
  'Projeto',
  'Categoria',
  'Status',
  'Vencimento',
  'Pago em',
  'Moeda',
  'Valor original',
  'Cotação',
  'Valor (R$)',
  'Criado por',
]
const EXPENSE_WIDTHS = [12, 38, 24, 24, 20, 14, 13, 13, 8, 15, 10, 16, 22]

function addExpensesSheet(
  wb: ExcelJS.Workbook,
  rows: ExportExpenseRow[],
  withLinks: boolean,
): void {
  const ws = wb.addWorksheet('Lançamentos', { properties: { tabColor: { argb: C.headText } } })
  const headers = withLinks ? [...EXPENSE_HEADERS, 'Comprovante'] : EXPENSE_HEADERS
  const widths = withLinks ? [...EXPENSE_WIDTHS, 16] : EXPENSE_WIDTHS
  ws.columns = widths.map((width) => ({ width }))
  const head = ws.getRow(1)
  headers.forEach((h, i) => (head.getCell(i + 1).value = h))
  styleHeaderRow(head)
  head.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' }
  head.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' }
  head.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' }

  rows.forEach((r, i) => {
    const row = ws.getRow(i + 2)
    row.getCell(1).value = toExcelDate(r.date)
    row.getCell(2).value = r.description
    row.getCell(3).value = r.vendor
    row.getCell(4).value = r.project
    row.getCell(5).value = r.category
    row.getCell(6).value = r.status
    row.getCell(7).value = toExcelDate(r.dueDate)
    row.getCell(8).value = toExcelDate(r.paidOn)
    row.getCell(9).value = r.currency
    row.getCell(10).value = num(r.amountOriginal)
    row.getCell(11).value = r.fxRate === null ? null : num(r.fxRate)
    row.getCell(12).value = num(r.amountBrl)
    row.getCell(13).value = r.createdBy
    if (withLinks) {
      row.getCell(14).value = r.receiptUrl ? { text: 'Abrir', hyperlink: r.receiptUrl } : ''
    }
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c)
      cell.font = { name: FONT, size: 11, color: { argb: C.text } }
      cell.border = border(C.line)
      cell.alignment = { vertical: 'middle' }
      if (i % 2 === 1) cell.fill = fill(C.stripe)
    }
    ;[1, 7, 8].forEach((c) => (row.getCell(c).numFmt = DATE_FMT))
    row.getCell(10).numFmt = r.currency === 'USD' ? '"US$ "#,##0.00' : MONEY_FMT
    row.getCell(11).numFmt = '0.0000'
    row.getCell(12).numFmt = MONEY_FMT
    const st = STATUS_STYLE[r.status]
    if (st) {
      const cell = row.getCell(6)
      cell.fill = fill(st.fill)
      cell.font = { name: FONT, size: 11, bold: true, color: { argb: st.text } }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
    }
    if (withLinks && r.receiptUrl) {
      row.getCell(14).font = { name: FONT, size: 11, underline: true, color: { argb: C.infoText } }
    }
    row.height = 20
  })

  const lastData = rows.length + 1
  const totalRow = ws.getRow(lastData + 1)
  totalRow.getCell(2).value = 'Total (respeita o filtro)'
  totalRow.getCell(12).value = {
    formula: `SUBTOTAL(109,L2:L${Math.max(lastData, 2)})`,
    result: sum(rows.map((r) => r.amountBrl)),
  }
  for (let c = 1; c <= headers.length; c++) {
    const cell = totalRow.getCell(c)
    cell.font = { name: FONT, bold: true, size: 11, color: { argb: C.text } }
    cell.fill = fill(C.totalFill)
    cell.border = border(C.lineStrong)
  }
  totalRow.getCell(12).numFmt = MONEY_FMT
  totalRow.height = 22

  ws.views = [{ state: 'frozen', ySplit: 1 }]
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(lastData, 1), column: headers.length },
  }
  printSetup(ws, '1:1')
}

/* ------------------------ Por projeto / categoria / mês ------------------------ */

function addBreakdownSheet(
  wb: ExcelJS.Workbook,
  name: string,
  nameHeader: string,
  rows: ExportBreakdownRow[],
  d: ReportData,
): void {
  const ws = wb.addWorksheet(name, { views: [{ showGridLines: false }] })
  ws.columns = [
    { width: 36 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 22 },
  ]
  banner(ws, 6, `${name} · ${d.workspaceName}`, `Período: ${d.periodLabel} · ${d.projectLabel}`)
  writeBudgetTable(ws, 4, nameHeader, rows, d.alertPct)
  ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  printSetup(ws, '4:4')
}

function addMonthsSheet(wb: ExcelJS.Workbook, d: ReportData): void {
  const ws = wb.addWorksheet('Mês a mês', { views: [{ showGridLines: false }] })
  ws.columns = [{ width: 22 }, { width: 18 }, { width: 18 }, { width: 18 }]
  banner(ws, 4, `Mês a mês · ${d.workspaceName}`, `Período: ${d.periodLabel} · ${d.projectLabel}`)
  const head = ws.getRow(4)
  ;['Mês', 'Realizado', 'A pagar', 'Total'].forEach((h, i) => (head.getCell(i + 1).value = h))
  styleHeaderRow(head)
  ;[2, 3, 4].forEach(
    (c) => (head.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' }),
  )

  d.months.forEach((m, i) => {
    const n = 5 + i
    const row = ws.getRow(n)
    row.getCell(1).value = m.label
    row.getCell(2).value = num(m.realizado)
    row.getCell(3).value = num(m.aPagar)
    row.getCell(4).value = {
      formula: `B${n}+C${n}`,
      result: new Decimal(m.realizado).plus(m.aPagar).toNumber(),
    }
    row.height = 20
    for (let c = 1; c <= 4; c++) {
      const cell = row.getCell(c)
      cell.font = { name: FONT, size: 11, color: { argb: C.text } }
      cell.border = border(C.line)
      cell.alignment = { vertical: 'middle' }
      if (c > 1) cell.numFmt = MONEY_FMT
    }
  })

  const first = 5
  const last = 4 + d.months.length
  const total = ws.getRow(last + 1)
  total.getCell(1).value = 'Total'
  if (d.months.length > 0) {
    ;(['B', 'C', 'D'] as const).forEach((col, i) => {
      const values = d.months.map((m) =>
        i === 0
          ? m.realizado
          : i === 1
            ? m.aPagar
            : new Decimal(m.realizado).plus(m.aPagar).toString(),
      )
      total.getCell(i + 2).value = {
        formula: `SUM(${col}${first}:${col}${last})`,
        result: sum(values),
      }
    })
  }
  for (let c = 1; c <= 4; c++) {
    const cell = total.getCell(c)
    cell.font = { name: FONT, bold: true, size: 11, color: { argb: C.text } }
    cell.fill = fill(C.totalFill)
    cell.border = border(C.lineStrong)
    if (c > 1) cell.numFmt = MONEY_FMT
  }
  total.height = 22
  ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  printSetup(ws, '4:4')
}

/* -------------------------------- public API -------------------------------- */

async function loadExcelJs(): Promise<typeof ExcelJS> {
  const mod = (await import('exceljs')) as unknown as { default?: typeof ExcelJS } & typeof ExcelJS
  return mod.default ?? mod
}

function baseWorkbook(
  lib: typeof ExcelJS,
  title: string,
  author: string,
  when: Date,
): ExcelJS.Workbook {
  const wb = new lib.Workbook()
  wb.creator = author
  wb.lastModifiedBy = author
  wb.created = when
  wb.modified = when
  wb.title = title
  wb.company = 'CostTrack'
  return wb
}

/** Builds the report workbook (Resumo, Lançamentos, Por projeto, Por categoria, Mês a mês). */
export async function buildReportWorkbook(
  d: ReportData,
  opts: WorkbookOptions,
): Promise<ExcelJS.Workbook> {
  const lib = await loadExcelJs()
  const wb = baseWorkbook(
    lib,
    `Relatório de custos · ${d.workspaceName}`,
    d.generatedBy,
    d.generatedAt,
  )
  if (opts.includeSummary) addSummarySheet(wb, d, opts)
  addExpensesSheet(wb, d.expenses, opts.includeReceiptLinks)
  if (opts.includeBreakdowns) {
    addBreakdownSheet(wb, 'Por projeto', 'Projeto', d.projects, d)
    addBreakdownSheet(wb, 'Por categoria', 'Categoria', d.categories, d)
    addMonthsSheet(wb, d)
  }
  const wanted = opts.activeSheet ? wb.getWorksheet(opts.activeSheet) : undefined
  const active = wanted ?? wb.worksheets[0]
  if (active) {
    wb.views = [
      {
        x: 0,
        y: 0,
        width: 10000,
        height: 20000,
        firstSheet: 0,
        activeTab: wb.worksheets.indexOf(active),
        visibility: 'visible',
      },
    ]
  }
  return wb
}

/** Portfolio file: one sheet per view (Resumo and Espaços). */
export async function buildPortfolioWorkbook(d: PortfolioData): Promise<ExcelJS.Workbook> {
  const lib = await loadExcelJs()
  const wb = baseWorkbook(lib, 'Portfólio CostTrack', d.generatedBy, d.generatedAt)
  const rows: ExportBreakdownRow[] = d.spaces.map((s) => ({
    name: s.name,
    orcamento: s.orcamento,
    realizado: s.realizado,
    aPagar: s.aPagar,
  }))

  const summary = wb.addWorksheet('Resumo', {
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: C.navy } },
  })
  summary.columns = [
    { width: 34 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 26 },
  ]
  banner(
    summary,
    6,
    'CostTrack · Portfólio',
    `Período: ${d.periodLabel} · ${d.spaces.length} ${d.spaces.length === 1 ? 'espaço' : 'espaços'} · Gerado em ${formatBr(d.generatedAt)} por ${d.generatedBy}`,
  )
  const totals = rows.reduce(
    (a, r) => ({
      o: a.o.plus(r.orcamento),
      r: a.r.plus(r.realizado),
      p: a.p.plus(r.aPagar),
    }),
    { o: new Decimal(0), r: new Decimal(0), p: new Decimal(0) },
  )
  const kpis: [string, Decimal][] = [
    ['Orçamento', totals.o],
    ['Realizado', totals.r],
    ['A pagar', totals.p],
    ['Saldo', totals.o.minus(totals.r).minus(totals.p)],
  ]
  kpis.forEach(([label, value], i) => {
    const l = summary.getRow(4).getCell(i + 1)
    l.value = label.toUpperCase()
    l.font = { name: FONT, size: 9, bold: true, color: { argb: C.muted } }
    l.fill = fill(C.stripe)
    l.border = border(C.line)
    l.alignment = { indent: 1 }
    const v = summary.getRow(5).getCell(i + 1)
    v.value = value.toNumber()
    v.numFmt = MONEY_FMT
    v.font = { name: FONT, size: 16, bold: true, color: { argb: C.text } }
    v.fill = fill(C.stripe)
    v.border = border(C.line)
    v.alignment = { indent: 1, vertical: 'middle' }
  })
  summary.getRow(5).height = 30
  summary.getCell('A7').value = 'ORÇAMENTO POR ESPAÇO'
  summary.getCell('A7').font = { name: FONT, size: 11, bold: true, color: { argb: C.headText } }
  writeBudgetTable(summary, 8, 'Espaço', rows, d.alertPct)
  printSetup(summary)

  const ws = wb.addWorksheet('Espaços', { properties: { tabColor: { argb: C.headText } } })
  const headers = [
    'Espaço',
    'Seu perfil',
    'Projetos ativos',
    'Orçamento',
    'Realizado',
    'A pagar',
    'Saldo',
    '% usado',
    'Atrasados',
    'Em aprovação',
  ]
  ws.columns = [30, 16, 15, 17, 17, 17, 17, 11, 12, 15].map((width) => ({ width }))
  const head = ws.getRow(1)
  headers.forEach((h, i) => (head.getCell(i + 1).value = h))
  styleHeaderRow(head)
  d.spaces.forEach((s, i) => {
    const n = i + 2
    const row = ws.getRow(n)
    row.getCell(1).value = s.name
    row.getCell(2).value = s.role
    row.getCell(3).value = s.projetos
    row.getCell(4).value = num(s.orcamento)
    row.getCell(5).value = num(s.realizado)
    row.getCell(6).value = num(s.aPagar)
    row.getCell(7).value = {
      formula: `D${n}-E${n}-F${n}`,
      result: new Decimal(s.orcamento).minus(s.realizado).minus(s.aPagar).toNumber(),
    }
    row.getCell(8).value = {
      formula: `IF(D${n}=0,0,E${n}/D${n})`,
      result: new Decimal(s.orcamento).isZero()
        ? 0
        : new Decimal(s.realizado).div(s.orcamento).toNumber(),
    }
    row.getCell(9).value = s.atrasados
    row.getCell(10).value = s.emAprovacao
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c)
      cell.font = { name: FONT, size: 11, color: { argb: C.text } }
      cell.border = border(C.line)
      cell.alignment = { vertical: 'middle' }
      if (i % 2 === 1) cell.fill = fill(C.stripe)
    }
    ;[4, 5, 6, 7].forEach((c) => (row.getCell(c).numFmt = MONEY_FMT))
    row.getCell(8).numFmt = PCT_FMT
    row.height = 20
  })
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(d.spaces.length + 1, 1), column: headers.length },
  }
  printSetup(ws, '1:1')
  return wb
}

export async function workbookToBlob(wb: ExcelJS.Workbook): Promise<Blob> {
  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}
