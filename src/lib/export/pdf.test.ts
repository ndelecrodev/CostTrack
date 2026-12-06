// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  PDF_MAX_ROWS,
  PdfTooLargeError,
  buildReportPdf,
  compactMoney,
  niceMax,
  pdfText,
  type PdfOptions,
} from './pdf'
import type { ExportExpenseRow, ReportData } from './types'

const row = (i: number, over: Partial<ExportExpenseRow> = {}): ExportExpenseRow => ({
  date: '2026-11-10',
  description: `Servidor em nuvem ${i}`,
  vendor: 'Vercel',
  project: 'Plataforma web',
  category: 'Infraestrutura',
  status: 'A pagar',
  dueDate: '2026-11-20',
  paidOn: null,
  currency: 'BRL',
  amountOriginal: '1200.00',
  fxRate: null,
  amountBrl: '1200.00',
  createdBy: 'Ana Souza',
  ...over,
})

function data(expenses: ExportExpenseRow[] = [row(1)]): ReportData {
  return {
    workspaceName: 'Clínica Aurora',
    generatedBy: 'Ana Souza',
    generatedAt: new Date(2026, 11, 5, 14, 30),
    periodLabel: '01/01/2026 a 31/12/2026',
    projectLabel: 'Todos os projetos',
    alertPct: 70,
    kpis: { orcamento: '100000.00', realizado: '42000.00', aPagar: '8000.00', saldo: '50000.00' },
    projects: [
      { name: 'Plataforma web', orcamento: '100000.00', realizado: '42000.00', aPagar: '8000.00' },
      { name: 'Aplicativo', orcamento: '20000.00', realizado: '25000.00', aPagar: '0.00' },
    ],
    categories: [
      { name: 'Infraestrutura', orcamento: '0.00', realizado: '42000.00', aPagar: '8000.00' },
    ],
    months: [
      { label: 'out/26', realizado: '20000.00', aPagar: '1000.00' },
      { label: 'nov/26', realizado: '22000.00', aPagar: '7000.00' },
    ],
    expenses,
  }
}

const SUMMARY: PdfOptions = {
  title: 'Resumo executivo',
  summary: true,
  breakdowns: true,
  expenses: false,
  compress: false,
}
const LIST: PdfOptions = {
  title: 'Lançamentos detalhados',
  summary: false,
  breakdowns: false,
  expenses: true,
  compress: false,
}

/** Uncompressed PDFs keep their text readable, so the content can be checked. */
async function read(blob: Blob): Promise<string> {
  return Buffer.from(await blob.arrayBuffer()).toString('latin1')
}
const pageCount = (pdf: string) => (pdf.match(/\/Type \/Page\b/g) ?? []).length

describe('report PDF', () => {
  it('is a real PDF with the workspace, period and totals on the first page', async () => {
    const blob = await buildReportPdf(data(), SUMMARY)
    expect(blob.type).toBe('application/pdf')
    const pdf = await read(blob)
    expect(pdf.startsWith('%PDF-')).toBe(true)
    for (const s of [
      'Resumo executivo',
      'Cl\xednica Aurora',
      '01/01/2026 a 31/12/2026',
      'Todos os projetos',
      'Plataforma web',
      'Infraestrutura',
    ]) {
      expect(pdf, s).toContain(s)
    }
    // exact money straight from the database values, formatted the Brazilian way
    expect(pdf).toContain('100.000,00')
    expect(pdf).toContain('42.000,00')
    expect(pdf).toContain('50.000,00')
  })

  it('is portrait without the list and landscape with it', async () => {
    const portrait = await read(await buildReportPdf(data(), SUMMARY))
    const landscape = await read(await buildReportPdf(data(), LIST))
    expect(portrait).toMatch(/\/MediaBox \[0 0 595/)
    expect(landscape).toMatch(/\/MediaBox \[0 0 841/)
  })

  it('numbers every page and carries who generated it', async () => {
    const many = Array.from({ length: 160 }, (_, i) => row(i + 1))
    const pdf = await read(await buildReportPdf(data(many), LIST))
    const pages = pageCount(pdf)
    expect(pages).toBeGreaterThan(2)
    expect(pdf).toContain(`P\xe1gina 1 de ${pages}`)
    expect(pdf).toContain(`P\xe1gina ${pages} de ${pages}`)
    expect(pdf).toContain('Gerado por Ana Souza')
    expect(pdf).toContain('05/12/2026 14:30')
  })

  it('totals the list with exact decimals', async () => {
    const rows = [
      row(1, { amountBrl: '0.10' }),
      row(2, { amountBrl: '0.20' }),
      row(3, { amountBrl: '1000.01' }),
    ]
    const pdf = await read(await buildReportPdf(data(rows), LIST))
    expect(pdf).toContain('1.000,31')
    expect(pdf).toContain('Total de 3 lan\xe7amentos')
  })

  it('shows dollar entries with their original value and rate', async () => {
    const pdf = await read(
      await buildReportPdf(
        data([
          row(1, { currency: 'USD', amountOriginal: '100', fxRate: '5.54', amountBrl: '554.00' }),
        ]),
        LIST,
      ),
    )
    expect(pdf).toContain('554,00')
    expect(pdf).toContain('US$ 100,00')
    expect(pdf).toContain('5,5400')
  })

  it('splits the payables into overdue and on time', async () => {
    const rows = [
      row(1, { status: 'Atrasado', amountBrl: '900.00' }),
      row(2, { status: 'A pagar', amountBrl: '300.00' }),
    ]
    const pdf = await read(
      await buildReportPdf(data(rows), { ...LIST, title: 'Contas a pagar', payables: true }),
    )
    expect(pdf).toContain('Atrasado')
    expect(pdf).toContain('A pagar em dia')
    expect(pdf).toContain('1.200,00')
  })

  it('refuses a list too long to be readable', async () => {
    const huge = Array.from({ length: PDF_MAX_ROWS + 1 }, (_, i) => row(i))
    await expect(buildReportPdf(data(huge), LIST)).rejects.toBeInstanceOf(PdfTooLargeError)
    // the summary does not carry the list, so it is not limited
    await expect(buildReportPdf(data(huge), SUMMARY)).resolves.toBeInstanceOf(Blob)
  })

  it('never lets characters the font cannot draw (or markup) through as they are', async () => {
    const pdf = await read(
      await buildReportPdf(
        data([row(1, { description: 'Reuni\xe3o \u{1F680} <script>alert(1)</script> ≥ 5' })]),
        LIST,
      ),
    )
    expect(pdf).not.toContain('\u{1F680}')
    // long cells wrap, so check the pieces: the rocket became "?" and the markup stays plain text
    expect(pdf).toContain('Reuni\xe3o ?')
    expect(pdf).toContain('script')
    expect(pdf).toContain('alert')
  })
})

describe('helpers', () => {
  it('pdfText keeps Portuguese text and replaces the rest', () => {
    expect(pdfText('Ação — “ok” • R$ 5,00')).toBe('Ação — “ok” • R$ 5,00')
    expect(pdfText('a\u0000b\n\tc')).toBe('a b c')
    expect(pdfText('x'.repeat(20), 10)).toBe(`${'x'.repeat(9)}…`)
    expect(pdfText(null)).toBe('')
  })

  it('pdfText turns look-alikes into plain characters instead of question marks', () => {
    expect(pdfText('a ' + String.fromCharCode(0x2212) + ' b')).toBe('a - b')
    expect(
      pdfText('x ' + String.fromCharCode(0x2265) + ' 5 ' + String.fromCharCode(0x2192) + ' ok'),
    ).toBe('x >= 5 -> ok')
  })

  it('compactMoney shortens axis labels', () => {
    expect(compactMoney(500)).toBe('500')
    expect(compactMoney(12500)).toBe('12,5 mil')
    expect(compactMoney(1_200_000)).toBe('1,2 mi')
  })

  it('niceMax rounds the axis up to a clean number', () => {
    expect(niceMax(0)).toBe(1)
    expect(niceMax(23)).toBe(25)
    expect(niceMax(28_000)).toBe(50_000)
    expect(niceMax(100_000)).toBe(100_000)
    expect(niceMax(100_001)).toBe(200_000)
  })
})
