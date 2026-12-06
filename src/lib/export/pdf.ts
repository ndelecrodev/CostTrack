import Decimal from 'decimal.js'
import type { jsPDF as JsPdf } from 'jspdf'
import { PRODUCT_NAME } from '@/config'
import { formatDate } from '@/lib/dates'
import { formatBRL, formatPct, percentOf } from '@/lib/money'
import type { ExportBreakdownRow, ExportExpenseRow, ExportStatus, ReportData } from './types'

/** More rows than this and a PDF stops being something a person reads: use Excel instead. */
export const PDF_MAX_ROWS = 3000

export class PdfTooLargeError extends Error {
  constructor(public readonly total: number) {
    super(`PDF would have ${total} rows`)
  }
}

export interface PdfOptions {
  /** Big title on the first page, e.g. "Resumo executivo". */
  title: string
  /** Indicators and the month-by-month chart. */
  summary: boolean
  /** With `summary`, leave the monthly chart out (default: show it). */
  chart?: boolean
  /** Budget by project and spend by category. */
  breakdowns: boolean
  /** The list of expenses. */
  expenses: boolean
  /** Payables view: shows what is overdue and what is still to come. */
  payables?: boolean
  /** Off only in tests, so the text can be read back from the file. */
  compress?: boolean
}

type RGB = [number, number, number]
const C = {
  navy: [22, 41, 107] as RGB,
  primary: [37, 71, 192] as RGB,
  primarySoft: [157, 177, 245] as RGB,
  ink: [16, 24, 40] as RGB,
  text: [71, 84, 103] as RGB,
  mute: [102, 112, 133] as RGB,
  line: [234, 236, 240] as RGB,
  lineStrong: [208, 213, 221] as RGB,
  zebra: [249, 250, 251] as RGB,
  soft: [238, 242, 255] as RGB,
  white: [255, 255, 255] as RGB,
  ok: [6, 118, 71] as RGB,
  warn: [181, 71, 8] as RGB,
  err: [180, 35, 24] as RGB,
}

const STATUS_COLOR: Record<ExportStatus, RGB> = {
  Pago: C.ok,
  'A pagar': C.warn,
  Atrasado: C.err,
  'Em aprovação': C.primary,
  Recusado: C.err,
}

const MARGIN = 14
const FOOTER_H = 14
const TOP_RUNNING = 22

/**
 * The built-in PDF fonts only know Latin-1 (plus a few punctuation marks), so anything else is
 * replaced instead of coming out as garbage. Control characters are dropped.
 */
/** Punctuation outside Latin-1 that the standard PDF fonts can still draw (as code points). */
const EXTRA = new Set([
  0x2013, // en dash
  0x2014, // em dash
  0x2018, // curly quotes
  0x2019,
  0x201c,
  0x201d,
  0x2022, // bullet
  0x2026, // ellipsis
  0x20ac, // euro
  0x2122, // trademark
])

function drawable(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0
  return (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || EXTRA.has(cp)
}

/** Look-alikes outside Latin-1 that have a plain equivalent (minus sign, arrow, comparison signs). */
const LOOKALIKES = new Map<number, string>([
  [0x2010, '-'],
  [0x2011, '-'],
  [0x2012, '-'],
  [0x2212, '-'],
  [0x2192, '->'],
  [0x2265, '>='],
  [0x2264, '<='],
])

export function pdfText(value: unknown, max = 400): string {
  const s = String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const out = Array.from(
    s,
    (ch) => LOOKALIKES.get(ch.codePointAt(0) ?? 0) ?? (drawable(ch) ? ch : '?'),
  ).join('')
  return out.length > max ? `${out.slice(0, max - 1)}…` : out
}

/** "12,5 mil", "1,2 mi": short numbers for chart axes. */
export function compactMoney(n: number): string {
  const f = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  if (n >= 1_000_000) return `${f(n / 1_000_000)} mi`
  if (n >= 1_000) return `${f(n / 1_000)} mil`
  return f(n)
}

/** A round top value for the chart axis (1, 2, 2,5, 5 times a power of ten). */
export function niceMax(max: number): number {
  if (max <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(max))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= max) return m * pow
  return 10 * pow
}

const sum = (rows: { amountBrl: string | number }[]) =>
  rows.reduce((t, r) => t.plus(r.amountBrl), new Decimal(0))

function fmtDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

interface Card {
  label: string
  value: string
  sub?: string
  tone?: RGB
}

export async function buildReportPdf(data: ReportData, opts: PdfOptions): Promise<Blob> {
  if (opts.expenses && data.expenses.length > PDF_MAX_ROWS) {
    throw new PdfTooLargeError(data.expenses.length)
  }
  const [{ jsPDF }, tables] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc: JsPdf = new jsPDF({
    orientation: opts.expenses ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: opts.compress ?? true,
  })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const contentW = pageW - MARGIN * 2
  const bottom = pageH - FOOTER_H - 4

  const setFill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const setDraw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2])
  const setText = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const text = (s: string, x: number, y: number, o?: { align?: 'left' | 'right' | 'center' }) =>
    doc.text(pdfText(s), x, y, o)

  /* ------------------------------ cover band ------------------------------ */
  function drawCover(): number {
    setFill(C.navy)
    doc.rect(0, 0, pageW, 34, 'F')
    setFill(C.primary)
    doc.roundedRect(MARGIN, 9, 9, 9, 2, 2, 'F')
    setText(C.white)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    text('C', MARGIN + 4.5, 15.4, { align: 'center' })
    doc.setFontSize(10)
    text(PRODUCT_NAME, MARGIN + 12, 15.3)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    setText([190, 200, 235])
    text(`Gerado em ${fmtDateTime(data.generatedAt)}`, pageW - MARGIN, 15.3, { align: 'right' })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(19)
    setText(C.white)
    text(opts.title, MARGIN, 27)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    setText([205, 213, 240])
    return 34
  }

  let y = drawCover()
  // who/what/when, right under the band
  doc.setFontSize(9.5)
  setText(C.ink)
  doc.setFont('helvetica', 'bold')
  text(data.workspaceName, MARGIN, y + 9)
  doc.setFont('helvetica', 'normal')
  setText(C.text)
  text(`${data.periodLabel}  ·  ${data.projectLabel}`, MARGIN, y + 14.5)
  y += 22

  /* ------------------------------ cards ------------------------------ */
  function drawCards(cards: Card[]): void {
    const gap = 4
    const w = (contentW - gap * (cards.length - 1)) / cards.length
    const h = cards.some((c) => c.sub) ? 25 : 19
    cards.forEach((c, i) => {
      const x = MARGIN + i * (w + gap)
      setFill(C.white)
      setDraw(C.lineStrong)
      doc.setLineWidth(0.25)
      doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD')
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      setText(C.mute)
      text(c.label, x + 4, y + 6.5)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(w > 60 ? 15 : 13)
      setText(c.tone ?? C.ink)
      text(c.value, x + 4, y + (c.sub ? 15 : 14.5))
      if (c.sub) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7.5)
        setText(C.mute)
        text(c.sub, x + 4, y + 20.5)
      }
    })
    y += h + 8
  }

  function sectionTitle(title: string, note?: string): void {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    setText(C.ink)
    text(title, MARGIN, y)
    if (note) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      setText(C.mute)
      text(note, pageW - MARGIN, y, { align: 'right' })
    }
    setDraw(C.line)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, y + 2, pageW - MARGIN, y + 2)
    y += 8
  }

  function ensure(needed: number): void {
    if (y + needed > bottom) {
      doc.addPage()
      y = TOP_RUNNING + 4
    }
  }

  /* ------------------------------ summary ------------------------------ */
  if (opts.summary) {
    const k = data.kpis
    const saldoNeg = new Decimal(k.saldo).lt(0)
    drawCards([
      { label: 'Orçamento', value: formatBRL(k.orcamento), sub: 'projetos ativos no período' },
      {
        label: 'Realizado',
        value: formatBRL(k.realizado),
        sub: `${formatPct(percentOf(k.realizado, k.orcamento))} do orçamento`,
      },
      { label: 'A pagar', value: formatBRL(k.aPagar), tone: C.warn, sub: 'compromissos em aberto' },
      {
        label: 'Saldo disponível',
        value: formatBRL(k.saldo),
        tone: saldoNeg ? C.err : C.ok,
        sub: 'o que ainda pode gastar',
      },
    ])
    if (data.months.length > 0 && opts.chart !== false) {
      ensure(78)
      sectionTitle('Gasto mensal')
      drawMonthlyChart(doc, MARGIN, y, contentW, 56, data.months, {
        setFill,
        setDraw,
        setText,
        text,
      })
      y += 62
    }
  } else if (opts.expenses) {
    // list-only reports still get a short strip with the numbers that frame the list
    const rows = data.expenses
    const late = sum(rows.filter((r) => r.status === 'Atrasado'))
    const open = sum(rows.filter((r) => r.status === 'A pagar'))
    const approval = sum(rows.filter((r) => r.status === 'Em aprovação'))
    drawCards(
      opts.payables
        ? [
            { label: 'Lançamentos em aberto', value: String(rows.length) },
            { label: 'Atrasado', value: formatBRL(late), tone: late.gt(0) ? C.err : C.ink },
            { label: 'A pagar em dia', value: formatBRL(open), tone: C.warn },
            { label: 'Total em aberto', value: formatBRL(late.plus(open)) },
          ]
        : [
            { label: 'Lançamentos', value: String(rows.length) },
            { label: 'Total exibido', value: formatBRL(sum(rows)) },
            { label: 'Atrasado', value: formatBRL(late), tone: late.gt(0) ? C.err : C.ink },
            {
              label: 'Em aprovação',
              value: formatBRL(approval),
              tone: approval.gt(0) ? C.primary : C.ink,
            },
          ],
    )
  }

  /* ------------------------------ tables ------------------------------ */
  const baseStyles = {
    font: 'helvetica',
    fontSize: 8.5,
    textColor: C.ink,
    cellPadding: { top: 2.4, bottom: 2.4, left: 2.6, right: 2.6 },
    lineColor: C.line,
    lineWidth: 0.2,
    overflow: 'linebreak' as const,
    valign: 'middle' as const,
  }
  const headStyles = {
    fillColor: C.navy,
    textColor: C.white,
    fontStyle: 'bold' as const,
    fontSize: 8,
    halign: 'left' as const,
  }
  const common = {
    theme: 'grid' as const,
    styles: baseStyles,
    headStyles,
    alternateRowStyles: { fillColor: C.zebra },
    margin: { top: TOP_RUNNING + 2, bottom: FOOTER_H + 6, left: MARGIN, right: MARGIN },
    showHead: 'everyPage' as const,
  }

  function drawTable(options: Parameters<typeof tables.__createTable>[1]): void {
    const table = tables.__createTable(doc, { ...common, ...options, startY: y })
    tables.__drawTable(doc, table)
    y = (table.finalY ?? y) + 8
  }

  const num = { halign: 'right' as const, cellWidth: 34 }

  /** Orçamento x realizado, with a bar that turns orange at the limit and red past 100%. */
  function usageTable(rows: ExportBreakdownRow[], firstTitle: string): void {
    const uso = rows.map((r) =>
      new Decimal(r.orcamento).gt(0) ? percentOf(r.realizado, r.orcamento).toNumber() : null,
    )
    drawTable({
      head: [[firstTitle, 'Orçamento', 'Realizado', 'A pagar', 'Uso do orçamento']],
      body: rows.map((r, i) => [
        pdfText(r.name, 80),
        formatBRL(r.orcamento),
        formatBRL(r.realizado),
        formatBRL(r.aPagar),
        uso[i] === null ? '—' : '',
      ]),
      columnStyles: {
        0: { cellWidth: 'auto', fontStyle: 'bold' },
        1: num,
        2: num,
        3: num,
        4: { cellWidth: opts.expenses ? 62 : 46 },
      },
      didParseCell: (h) => {
        if (h.section === 'head' && h.column.index >= 1 && h.column.index <= 3) {
          h.cell.styles.halign = 'right'
        }
      },
      didDrawCell: (h) => {
        if (h.section !== 'body' || h.column.index !== 4) return
        const pct = uso[h.row.index]
        if (pct === null || pct === undefined) return
        const x = h.cell.x + 2.6
        const w = h.cell.width - 5.2 - 13
        const by = h.cell.y + h.cell.height / 2 - 1.1
        setFill(C.line)
        doc.roundedRect(x, by, w, 2.2, 1.1, 1.1, 'F')
        const tone = pct > 100 ? C.err : pct >= data.alertPct ? C.warn : C.primary
        setFill(tone)
        doc.roundedRect(x, by, Math.max(0.8, (w * Math.min(100, pct)) / 100), 2.2, 1.1, 1.1, 'F')
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8)
        setText(tone)
        doc.text(pdfText(formatPct(pct)), h.cell.x + h.cell.width - 2.6, by + 2.1, {
          align: 'right',
        })
      },
    })
  }

  if (opts.breakdowns) {
    if (data.projects.length > 0) {
      ensure(40)
      sectionTitle('Orçamento por projeto', `alerta a partir de ${data.alertPct}% do orçamento`)
      usageTable(data.projects, 'Projeto')
    }
    if (data.categories.length > 0) {
      ensure(40)
      sectionTitle('Gasto por categoria')
      usageTable(data.categories, 'Categoria')
    }
  }

  if (opts.expenses) {
    if (opts.summary || opts.breakdowns) {
      doc.addPage()
      y = TOP_RUNNING + 4
    }
    sectionTitle(
      opts.payables ? 'Contas a pagar, por vencimento' : 'Lançamentos',
      `${data.expenses.length} ${data.expenses.length === 1 ? 'lançamento' : 'lançamentos'}`,
    )
    expensesTable(data.expenses)
  }

  function expensesTable(rows: ExportExpenseRow[]): void {
    const total = sum(rows)
    const body = rows.map((r) => [
      formatDate(r.date),
      pdfText(r.description, 220),
      pdfText(r.vendor, 60),
      pdfText(r.project, 60),
      pdfText(r.category, 60),
      r.status,
      r.dueDate ? formatDate(r.dueDate) : '—',
      r.currency === 'USD'
        ? `${formatBRL(r.amountBrl)}\n(US$ ${new Decimal(r.amountOriginal).toFixed(2).replace('.', ',')} · cot. ${new Decimal(r.fxRate ?? 0).toFixed(4).replace('.', ',')})`
        : formatBRL(r.amountBrl),
    ])
    drawTable({
      head: [
        [
          'Data',
          'Descrição',
          'Fornecedor',
          'Projeto',
          'Categoria',
          'Status',
          'Venc.',
          'Valor (R$)',
        ],
      ],
      body,
      foot: [
        [
          {
            content: `Total de ${rows.length} ${rows.length === 1 ? 'lançamento' : 'lançamentos'}`,
            colSpan: 7,
            styles: { halign: 'right' as const },
          },
          { content: formatBRL(total), styles: { halign: 'right' as const } },
        ],
      ],
      showFoot: 'lastPage',
      footStyles: { fillColor: C.soft, textColor: C.ink, fontStyle: 'bold', fontSize: 9 },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 36 },
        3: { cellWidth: 34 },
        4: { cellWidth: 30 },
        5: { cellWidth: 29, fontStyle: 'bold' },
        6: { cellWidth: 20 },
        7: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
      },
      didParseCell: (h) => {
        if (h.section === 'head' && h.column.index === 7) h.cell.styles.halign = 'right'
        if (h.section === 'body' && h.column.index === 5) {
          const color = STATUS_COLOR[rows[h.row.index]?.status ?? 'Pago']
          h.cell.styles.textColor = color
        }
        if (h.section === 'body' && h.column.index === 6) {
          if (rows[h.row.index]?.status === 'Atrasado') {
            h.cell.styles.textColor = C.err
            h.cell.styles.fontStyle = 'bold'
          }
        }
      },
    })
    const approval = sum(rows.filter((r) => r.status === 'Em aprovação'))
    const refused = sum(rows.filter((r) => r.status === 'Recusado'))
    if (approval.gt(0) || refused.gt(0)) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      setText(C.mute)
      const parts = [
        approval.gt(0) ? `${formatBRL(approval)} em aprovação` : '',
        refused.gt(0) ? `${formatBRL(refused)} recusados` : '',
      ].filter(Boolean)
      ensure(8)
      text(`O total inclui ${parts.join(' e ')}.`, MARGIN, y - 3)
    }
  }

  /* ------------------------------ running header and footer ------------------------------ */
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    if (p > 1) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      setText(C.navy)
      text(PRODUCT_NAME, MARGIN, 12)
      doc.setFont('helvetica', 'normal')
      setText(C.mute)
      text(`${data.workspaceName}  ·  ${opts.title}  ·  ${data.periodLabel}`, MARGIN + 22, 12)
      setDraw(C.line)
      doc.setLineWidth(0.3)
      doc.line(MARGIN, 15.5, pageW - MARGIN, 15.5)
    }
    setDraw(C.line)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, pageH - FOOTER_H, pageW - MARGIN, pageH - FOOTER_H)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setText(C.mute)
    text(
      `Gerado por ${pdfText(data.generatedBy, 60)} em ${fmtDateTime(data.generatedAt)}  ·  valores em R$`,
      MARGIN,
      pageH - FOOTER_H + 5.5,
    )
    text(`Página ${p} de ${pages}`, pageW - MARGIN, pageH - FOOTER_H + 5.5, { align: 'right' })
  }

  doc.setProperties({
    title: pdfText(`${opts.title} - ${data.workspaceName}`, 120),
    subject: pdfText(`${data.periodLabel} · ${data.projectLabel}`, 160),
    author: pdfText(data.generatedBy, 80),
    creator: PRODUCT_NAME,
  })
  return doc.output('blob')
}

interface Painter {
  setFill: (c: RGB) => void
  setDraw: (c: RGB) => void
  setText: (c: RGB) => void
  text: (s: string, x: number, y: number, o?: { align?: 'left' | 'right' | 'center' }) => void
}

/** Stacked bars (realized + still to pay) drawn as vectors, so they stay sharp at any zoom. */
function drawMonthlyChart(
  doc: JsPdf,
  x: number,
  y: number,
  w: number,
  h: number,
  months: ReportData['months'],
  p: Painter,
): void {
  const left = 22
  const bottomPad = 9
  const top = 6
  const plotW = w - left
  const plotH = h - bottomPad - top
  const totals = months.map((m) => new Decimal(m.realizado).plus(m.aPagar).toNumber())
  const max = niceMax(Math.max(0, ...totals))

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  for (let i = 0; i <= 4; i++) {
    const gy = y + top + plotH - (plotH * i) / 4
    p.setDraw(C.line)
    doc.setLineWidth(0.2)
    doc.line(x + left, gy, x + w, gy)
    p.setText(C.mute)
    p.text(compactMoney((max * i) / 4), x + left - 2, gy + 1, { align: 'right' })
  }

  const slot = plotW / Math.max(1, months.length)
  const barW = Math.min(16, slot * 0.55)
  months.forEach((m, i) => {
    const cx = x + left + slot * i + slot / 2
    const real = new Decimal(m.realizado).toNumber()
    const pay = new Decimal(m.aPagar).toNumber()
    const hReal = (plotH * real) / max
    const hPay = (plotH * pay) / max
    const base = y + top + plotH
    if (hReal > 0) {
      p.setFill(C.primary)
      doc.rect(cx - barW / 2, base - hReal, barW, hReal, 'F')
    }
    if (hPay > 0) {
      p.setFill(C.primarySoft)
      doc.rect(cx - barW / 2, base - hReal - hPay, barW, hPay, 'F')
    }
    p.setText(C.text)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    if (totals[i] && totals[i] > 0) {
      p.text(compactMoney(totals[i] ?? 0), cx, base - hReal - hPay - 1.6, { align: 'center' })
    }
    doc.setFont('helvetica', 'normal')
    p.setText(C.mute)
    p.text(m.label, cx, base + 4.5, { align: 'center' })
  })

  // legend, on the row of the section title (to its right)
  const ly = y - 6
  const lx = x + w - 52
  p.setFill(C.primary)
  doc.rect(lx, ly - 2.4, 3, 3, 'F')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  p.setText(C.text)
  p.text('Realizado', lx + 4.5, ly)
  p.setFill(C.primarySoft)
  doc.rect(lx + 26, ly - 2.4, 3, 3, 'F')
  p.text('A pagar', lx + 30.5, ly)
}
