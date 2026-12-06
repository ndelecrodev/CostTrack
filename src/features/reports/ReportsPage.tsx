import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, FileText } from 'lucide-react'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { Field } from '@/components/Field'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { isISODate, periodRange } from '@/lib/dates'
import { friendlyError } from '@/lib/errors'
import { PDF_MAX_ROWS, PdfTooLargeError, type PdfOptions } from '@/lib/export/pdf'
import { DEFAULT_PARAMS } from '@/features/expenses/filters'
import { useExpenseList, useLookups } from '@/features/expenses/hooks'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import {
  ExportTooLargeError,
  MAX_EXPORT_ROWS,
  downloadCsv,
  downloadExcel,
  downloadPdf,
  fetchAllExpenses,
  fetchPayables,
  type ExportContext,
  type ExportScope,
} from './collect'
import s from './reports.module.css'

type ModelId = 'resumo' | 'detalhados' | 'projeto' | 'contas'

/** What each model puts in the PDF. */
const PDF_BY_MODEL: Record<ModelId, PdfOptions> = {
  resumo: { title: 'Resumo executivo', summary: true, breakdowns: true, expenses: false },
  projeto: {
    title: 'Orçado x realizado por projeto',
    summary: true,
    chart: false,
    breakdowns: true,
    expenses: false,
  },
  detalhados: {
    title: 'Lançamentos detalhados',
    summary: false,
    breakdowns: false,
    expenses: true,
  },
  contas: {
    title: 'Contas a pagar',
    summary: false,
    breakdowns: false,
    expenses: true,
    payables: true,
  },
}

const MODELS: { id: ModelId; name: string; text: string }[] = [
  {
    id: 'resumo',
    name: 'Resumo executivo',
    text: 'Indicadores, orçamento por projeto e gasto por categoria. Ideal para reunião.',
  },
  {
    id: 'detalhados',
    name: 'Lançamentos detalhados',
    text: 'Todas as linhas com projeto, categoria, fornecedor, status e valor.',
  },
  {
    id: 'projeto',
    name: 'Por projeto',
    text: 'Orçado x realizado de cada projeto, com o detalhe por categoria.',
  },
  {
    id: 'contas',
    name: 'Contas a pagar',
    text: 'Só o que está a pagar ou atrasado, ordenado por vencimento.',
  },
]

export function ReportsPage() {
  const { current, user } = useWorkspace()
  const ws = current.id
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const lookups = useLookups(ws)
  const [model, setModel] = useState<ModelId>('resumo')
  const [busy, setBusy] = useState<'excel' | 'csv' | 'pdf' | null>(null)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')

  const defaults = useMemo(() => periodRange('ano'), [])
  const from = params.get('de') ?? defaults.from ?? ''
  const to = params.get('ate') ?? defaults.to ?? ''
  const project = params.get('projeto') ?? ''

  function setParam(key: 'de' | 'ate' | 'projeto', value: string) {
    const next = new URLSearchParams(params)
    if (value === '') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const datesOk = isISODate(from) && isISODate(to) && from <= to
  const projectName = lookups.data?.projects.find((p) => p.id === project)?.name
  const scope: ExportScope = {
    from: datesOk ? from : null,
    to: datesOk ? to : null,
    project,
    projectLabel: projectName ?? 'Todos os projetos',
  }
  const ctx: ExportContext = {
    ws,
    workspaceName: current.name,
    userName: user.name,
    alertPct: lookups.data?.settings.alert_pct ?? 70,
  }

  const base = { ...DEFAULT_PARAMS, project, dateFrom: scope.from, dateTo: scope.to, size: 1 }
  const all = useExpenseList(ws, base)
  const open = useExpenseList(ws, { ...base, status: 'a_pagar' })
  const late = useExpenseList(ws, { ...base, status: 'atrasado' })
  const count =
    model === 'contas'
      ? open.data && late.data
        ? open.data.total + late.data.total
        : null
      : (all.data?.total ?? null)

  async function run(kind: 'excel' | 'csv' | 'pdf') {
    setBusy(kind)
    setError('')
    try {
      setProgress('Buscando os lançamentos…')
      const rows =
        model === 'contas'
          ? await fetchPayables(ws, scope)
          : await fetchAllExpenses(
              ws,
              { ...DEFAULT_PARAMS, project, dateFrom: scope.from, dateTo: scope.to },
              (done, total) => setProgress(`Buscando os lançamentos… ${done} de ${total}`),
            )
      if (rows.length === 0) {
        setError('Não há lançamentos neste período e projeto.')
        return
      }
      setProgress(
        kind === 'excel'
          ? 'Montando o arquivo Excel…'
          : kind === 'pdf'
            ? 'Montando o PDF…'
            : 'Montando o CSV…',
      )
      await new Promise((r) => window.setTimeout(r, 30))
      const res =
        kind === 'excel'
          ? await downloadExcel(ctx, scope, rows, {
              includeSummary: model !== 'contas',
              includeBreakdowns: model !== 'contas',
              includeReceiptLinks: false,
              activeSheet:
                model === 'resumo' ? 'Resumo' : model === 'projeto' ? 'Por projeto' : 'Lançamentos',
            })
          : kind === 'pdf'
            ? await downloadPdf(ctx, scope, rows, PDF_BY_MODEL[model])
            : downloadCsv(ctx, rows)
      toast.show(
        `${res.fileName} baixado (${res.rows} ${res.rows === 1 ? 'lançamento' : 'lançamentos'}).`,
      )
    } catch (err) {
      setError(
        err instanceof ExportTooLargeError
          ? `São ${err.total} lançamentos, mais que o limite de ${MAX_EXPORT_ROWS} por arquivo. Reduza o período ou filtre por projeto.`
          : err instanceof PdfTooLargeError
            ? `São ${err.total} lançamentos, mais do que cabe num PDF legível (${PDF_MAX_ROWS}). Reduza o período, filtre por projeto ou baixe em Excel.`
            : friendlyError(err),
      )
    } finally {
      setBusy(null)
      setProgress('')
    }
  }

  return (
    <>
      <PageHeader
        title="Relatórios"
        subtitle="Escolha um modelo, ajuste o período e baixe em Excel, PDF ou CSV"
      />

      <div className={s.layout}>
        <section aria-label="Configurar relatório" className={s.config}>
          <fieldset className={s.group}>
            <legend className={s.legend}>Modelo</legend>
            {MODELS.map((m) => (
              <label key={m.id} className={`${s.choice} ${model === m.id ? s.choiceOn : ''}`}>
                <input
                  type="radio"
                  name="modelo"
                  checked={model === m.id}
                  onChange={() => setModel(m.id)}
                />
                <span>
                  <span className={s.choiceTitle}>{m.name}</span>
                  <span className={s.choiceText}>{m.text}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className={s.row2}>
            <Field
              label="De"
              type="date"
              value={from}
              onChange={(e) => setParam('de', e.target.value)}
              error={from !== '' && !isISODate(from) ? 'Data inválida.' : undefined}
            />
            <Field
              label="Até"
              type="date"
              value={to}
              onChange={(e) => setParam('ate', e.target.value)}
              error={
                to !== '' && !isISODate(to)
                  ? 'Data inválida.'
                  : datesOk || from === '' || to === ''
                    ? undefined
                    : 'A data final não pode ser antes da inicial.'
              }
            />
          </div>

          <div className={b.field}>
            <label className={b.label} htmlFor="rel-projeto">
              Projetos
            </label>
            <select
              id="rel-projeto"
              className={b.control}
              value={project}
              onChange={(e) => setParam('projeto', e.target.value)}
            >
              <option value="">
                Todos os projetos
                {lookups.data
                  ? ` (${lookups.data.projects.filter((p) => !p.archived).length})`
                  : ''}
              </option>
              {lookups.data?.projects
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>

          {progress && (
            <p role="status" className={b.help}>
              {progress}
            </p>
          )}
          {error && (
            <p role="alert" className={b.error}>
              {error}
            </p>
          )}

          <div className={s.actions}>
            <Button
              size="lg"
              loading={busy === 'excel'}
              disabled={!datesOk || busy !== null}
              onClick={() => void run('excel')}
            >
              <Download size={16} aria-hidden="true" />
              Baixar Excel
            </Button>
            <Button
              variant="secondary"
              size="lg"
              loading={busy === 'pdf'}
              disabled={!datesOk || busy !== null}
              onClick={() => void run('pdf')}
            >
              <FileText size={16} aria-hidden="true" />
              Baixar PDF
            </Button>
            <Button
              variant="secondary"
              size="lg"
              loading={busy === 'csv'}
              disabled={!datesOk || busy !== null}
              onClick={() => void run('csv')}
            >
              Baixar CSV
            </Button>
          </div>
        </section>

        <section aria-label="O que será baixado" className={s.side}>
          <div className={s.panel}>
            <strong>O que será baixado</strong>
            <p className={s.count} aria-live="polite">
              {count === null ? '—' : `${count} ${count === 1 ? 'lançamento' : 'lançamentos'}`}
            </p>
            <p>
              {datesOk
                ? `${from.split('-').reverse().join('/')} a ${to.split('-').reverse().join('/')}`
                : 'Período inválido'}{' '}
              · {scope.projectLabel}
            </p>
          </div>
          <div className={s.panel}>
            <strong>O que o arquivo já traz pronto</strong>
            <ul>
              <li>Cabeçalho congelado, filtros nas colunas e cores do app</li>
              <li>Valores em moeda (R$) e datas no padrão brasileiro</li>
              <li>Totais com fórmulas: se você editar um valor, a soma acompanha</li>
              <li>Barras de uso do orçamento e cor de alerta a partir do limite do espaço</li>
              <li>Gráfico mensal na aba Resumo</li>
              <li>Pronto para imprimir em A4 na horizontal</li>
              <li>
                No PDF: capa com o período, indicadores, gráfico e tabelas organizadas, com número
                de página, pronto para enviar ou imprimir
              </li>
            </ul>
          </div>
        </section>
      </div>
    </>
  )
}
