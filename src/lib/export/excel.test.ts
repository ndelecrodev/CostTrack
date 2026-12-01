// @vitest-environment node
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { buildPortfolioWorkbook, buildReportWorkbook } from './excel'
import type { PortfolioData, ReportData, WorkbookOptions } from './types'

const data: ReportData = {
  workspaceName: 'Clínica Aurora',
  generatedBy: 'Nicolas Delecrode',
  generatedAt: new Date(2026, 11, 1, 10, 30),
  periodLabel: '01/07/2026 a 31/12/2026',
  projectLabel: 'Todos os projetos',
  alertPct: 70,
  kpis: { orcamento: '480000.00', realizado: '312840.00', aPagar: '61200.00', saldo: '105960.00' },
  projects: [
    {
      name: 'Plataforma Web v2',
      orcamento: '220000.00',
      realizado: '158400.00',
      aPagar: '14800.00',
    },
    { name: 'App Mobile', orcamento: '140000.00', realizado: '96320.00', aPagar: '21300.00' },
  ],
  categories: [
    { name: 'Pessoas', orcamento: '300000.00', realizado: '200000.00', aPagar: '1000.10' },
  ],
  months: [
    { label: 'Jul', realizado: '38200.00', aPagar: '0' },
    { label: 'Ago', realizado: '44900.50', aPagar: '1000.10' },
  ],
  expenses: [
    {
      date: '2026-11-30',
      description: '=HYPERLINK("http://evil.example","clique")',
      vendor: '@cmd|calc',
      project: 'Plataforma Web v2',
      category: '+1+1',
      status: 'Pago',
      dueDate: '2026-12-10',
      paidOn: '2026-12-01',
      currency: 'USD',
      amountOriginal: '100.00',
      fxRate: '5.5400',
      amountBrl: '554.00',
      createdBy: '-ana',
    },
    {
      date: '2026-11-29',
      description: 'Figma Organization',
      vendor: 'Figma',
      project: 'App Mobile',
      category: 'Licenças e SaaS',
      status: 'Atrasado',
      dueDate: null,
      paidOn: null,
      currency: 'BRL',
      amountOriginal: '2340.00',
      fxRate: null,
      amountBrl: '2340.00',
      createdBy: 'Ana',
    },
  ],
}

const full: WorkbookOptions = {
  includeSummary: true,
  includeBreakdowns: true,
  includeReceiptLinks: false,
}

async function roundTrip(wb: ExcelJS.Workbook): Promise<ExcelJS.Workbook> {
  const buffer = await wb.xlsx.writeBuffer()
  const back = new ExcelJS.Workbook()
  await back.xlsx.load(buffer)
  return back
}

describe('report workbook', () => {
  it('has the five sheets in order, with document properties', async () => {
    const wb = await roundTrip(await buildReportWorkbook(data, full))
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Resumo',
      'Lançamentos',
      'Por projeto',
      'Por categoria',
      'Mês a mês',
    ])
    expect(wb.title).toBe('Relatório de custos · Clínica Aurora')
    expect(wb.creator).toBe('Nicolas Delecrode')
  })

  it('can leave out the summary and the breakdown sheets', async () => {
    const wb = await roundTrip(
      await buildReportWorkbook(data, { ...full, includeSummary: false, includeBreakdowns: false }),
    )
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Lançamentos'])
  })

  it('Resumo has the navy banner, the KPIs and totals as formulas', async () => {
    const ws = (await roundTrip(await buildReportWorkbook(data, full))).getWorksheet('Resumo')!
    expect(ws.getCell('A1').value).toBe('CostTrack · Relatório de custos · Clínica Aurora')
    expect((ws.getCell('A1').fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FF16296B')
    expect(ws.getCell('A2').value).toContain('Período: 01/07/2026 a 31/12/2026')
    expect(ws.getCell('A2').value).toContain('Gerado em 01/12/2026 10:30 por Nicolas Delecrode')
    expect(ws.getCell('A5').value).toBe(480000)
    expect(ws.getCell('D5').value).toBe(105960)
    // table: header row 8, data rows 9-10, total row 11
    expect(ws.getCell('E9').value).toMatchObject({ formula: 'B9-C9-D9' })
    expect(ws.getCell('F9').value).toMatchObject({ formula: 'IF(B9=0,0,C9/B9)' })
    expect(ws.getCell('B11').value).toMatchObject({ formula: 'SUM(B9:B10)', result: 360000 })
    expect(ws.getCell('E11').value).toMatchObject({ formula: 'SUM(E9:E10)' })
  })

  it('Resumo carries the usage data bar and the orange alert rule at the configured percentage', async () => {
    const wb = await buildReportWorkbook(data, full)
    type Cf = { rules: { type: string; formulae?: string[] }[] }
    const sheet = wb.getWorksheet('Resumo') as unknown as { conditionalFormattings: Cf[] }
    const rules = sheet.conditionalFormattings.flatMap((c) => c.rules)
    expect(rules.map((r) => r.type).sort()).toEqual(['dataBar', 'expression'])
    const expr = rules.find((r) => r.type === 'expression')
    expect(expr?.formulae?.[0]).toBe('$F9>=0.7')
  })

  it('Lançamentos: frozen header, auto filter, real dates, currency formats and a SUBTOTAL total', async () => {
    const ws = (await roundTrip(await buildReportWorkbook(data, full))).getWorksheet('Lançamentos')!
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
    expect(ws.autoFilter).toBe('A1:M3')
    expect(ws.getCell('A1').value).toBe('Data')
    expect((ws.getCell('A1').fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFEEF2FF')
    expect(ws.getCell('A1').font?.bold).toBe(true)

    const date = ws.getCell('A2').value as Date
    expect(date).toBeInstanceOf(Date)
    expect(date.toISOString().slice(0, 10)).toBe('2026-11-30')
    expect(ws.getCell('A2').numFmt).toBe('dd/mm/yyyy')
    expect(ws.getCell('L2').numFmt).toContain('R$')
    expect(ws.getCell('L2').value).toBe(554)
    expect(ws.getCell('J2').numFmt).toContain('US$')
    expect(ws.getCell('G3').value).toBeNull()

    expect(ws.getCell('L4').value).toMatchObject({ formula: 'SUBTOTAL(109,L2:L3)', result: 2894 })
    expect(ws.getCell('F2').value).toBe('Pago')
    expect((ws.getCell('F2').fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFECFDF3')
    expect((ws.getCell('F3').fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFFEF3F2')
  })

  it('never turns user text into formulas', async () => {
    const ws = (await roundTrip(await buildReportWorkbook(data, full))).getWorksheet('Lançamentos')!
    for (const addr of ['B2', 'C2', 'E2', 'M2']) {
      const cell = ws.getCell(addr)
      expect(cell.type).toBe(ExcelJS.ValueType.String)
      expect(typeof cell.value).toBe('string')
    }
    expect(ws.getCell('B2').value).toBe('=HYPERLINK("http://evil.example","clique")')
    expect(ws.getCell('C2').value).toBe('@cmd|calc')
  })

  it('Por projeto computes Saldo and % usado with formulas and totals with SUM', async () => {
    const ws = (await roundTrip(await buildReportWorkbook(data, full))).getWorksheet('Por projeto')!
    expect(ws.getCell('A4').value).toBe('Projeto')
    expect(ws.getCell('E5').value).toMatchObject({ formula: 'B5-C5-D5', result: 46800 })
    expect(ws.getCell('B7').value).toMatchObject({ formula: 'SUM(B5:B6)' })
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 })
  })

  it('Mês a mês totals use formulas', async () => {
    const ws = (await roundTrip(await buildReportWorkbook(data, full))).getWorksheet('Mês a mês')!
    expect(ws.getCell('D5').value).toMatchObject({ formula: 'B5+C5', result: 38200 })
    expect(ws.getCell('B7').value).toMatchObject({ formula: 'SUM(B5:B6)' })
  })

  it('is set up to print on A4 landscape, fitted to width, repeating the header and numbering pages', async () => {
    const wb = await buildReportWorkbook(data, full)
    const ws = wb.getWorksheet('Lançamentos')!
    expect(ws.pageSetup).toMatchObject({
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:1',
    })
    expect(ws.headerFooter.oddFooter).toContain('Página &P de &N')
  })

  it('adds a receipt link column only when asked', async () => {
    const withLinks = {
      ...data,
      expenses: [{ ...data.expenses[1]!, receiptUrl: 'https://x.example/r?t=1' }],
    }
    const wb = await roundTrip(
      await buildReportWorkbook(withLinks, { ...full, includeReceiptLinks: true }),
    )
    const cell = wb.getWorksheet('Lançamentos')!.getCell('N2')
    expect(cell.value).toMatchObject({ text: 'Abrir', hyperlink: 'https://x.example/r?t=1' })
    const plain = await roundTrip(await buildReportWorkbook(data, full))
    expect(plain.getWorksheet('Lançamentos')!.getCell('N1').value).toBeNull()
  })

  it('handles an empty period without broken formulas', async () => {
    const wb = await roundTrip(
      await buildReportWorkbook(
        { ...data, expenses: [], projects: [], categories: [], months: [] },
        full,
      ),
    )
    expect(wb.getWorksheet('Lançamentos')!.getCell('L2').value).toMatchObject({
      formula: 'SUBTOTAL(109,L2:L2)',
    })
    expect(wb.getWorksheet('Por projeto')!.getCell('B5').value).toBe(0)
  })

  it('opens on the requested sheet', async () => {
    const wb = await buildReportWorkbook(data, { ...full, activeSheet: 'Lançamentos' })
    expect(wb.views[0]?.activeTab).toBe(1)
  })
})

describe('portfolio workbook', () => {
  const portfolio: PortfolioData = {
    generatedBy: 'Nicolas Delecrode',
    generatedAt: new Date(2026, 11, 1, 10, 30),
    periodLabel: '01/01/2026 a 31/12/2026',
    alertPct: 70,
    spaces: [
      {
        name: 'Clínica Aurora',
        role: 'Administrador',
        orcamento: '480000.00',
        realizado: '300000.10',
        aPagar: '40000.00',
        atrasados: 3,
        emAprovacao: 2,
        projetos: 4,
      },
      {
        name: 'Estúdio Pixel',
        role: 'Gestor',
        orcamento: '150000.00',
        realizado: '120000.20',
        aPagar: '10000.00',
        atrasados: 0,
        emAprovacao: 0,
        projetos: 3,
      },
    ],
  }

  it('has one sheet per view with formulas for the derived columns', async () => {
    const wb = await roundTrip(await buildPortfolioWorkbook(portfolio))
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Resumo', 'Espaços'])
    const spaces = wb.getWorksheet('Espaços')!
    expect(spaces.getCell('G2').value).toMatchObject({ formula: 'D2-E2-F2' })
    expect(spaces.getCell('H2').value).toMatchObject({ formula: 'IF(D2=0,0,E2/D2)' })
    expect(spaces.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
    const summary = wb.getWorksheet('Resumo')!
    expect(summary.getCell('A5').value).toBe(630000)
    expect(summary.getCell('B11').value).toMatchObject({ formula: 'SUM(B9:B10)' })
  })
})
