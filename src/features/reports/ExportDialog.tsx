import { useId, useState } from 'react'
import { Download, Info, X } from 'lucide-react'
import { Button, IconButton } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { useModal } from '@/components/useModal'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { PDF_MAX_ROWS, PdfTooLargeError } from '@/lib/export/pdf'
import { formatBRL } from '@/lib/money'
import type { ExpenseRow } from '@/features/expenses/api'
import type { ListParams } from '@/features/expenses/filters'
import {
  ExportTooLargeError,
  MAX_EXPORT_ROWS,
  downloadCsv,
  downloadExcel,
  downloadPdf,
  fetchAllExpenses,
  fetchSelected,
  type ExportContext,
  type ExportScope,
} from './collect'
import s from './reports.module.css'

interface Props {
  ctx: ExportContext
  /** Filters currently applied on the list (the "filter" scope). */
  params: ListParams
  /** Context used for the summary sheets that follow the same filters. */
  scope: ExportScope
  /** Human text under the "filter" option, e.g. "Todos os projetos · Este mês". */
  scopeText: string
  /** Total rows matching the filters (from the list query). */
  filteredCount: number
  selectedIds: string[]
  /** Sum in reais of the selected rows already on screen. */
  selectedSum: string | null
  defaultScope?: 'filter' | 'selected'
  onClose: () => void
}

type Format = 'excel' | 'pdf' | 'csv'

export function ExportDialog({
  ctx,
  params,
  scope,
  scopeText,
  filteredCount,
  selectedIds,
  selectedSum,
  defaultScope = 'filter',
  onClose,
}: Props) {
  const toast = useToast()
  const titleId = useId()
  const containerRef = useModal(true, onClose)
  const hasSelection = selectedIds.length > 0
  const [which, setWhich] = useState<'filter' | 'selected'>(
    defaultScope === 'selected' && hasSelection ? 'selected' : 'filter',
  )
  const [format, setFormat] = useState<Format>('excel')
  const [summary, setSummary] = useState(true)
  const [breakdowns, setBreakdowns] = useState(true)
  const [links, setLinks] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')

  async function run() {
    setBusy(true)
    setError('')
    try {
      setProgress('Buscando os lançamentos…')
      const rows: ExpenseRow[] =
        which === 'selected'
          ? await fetchSelected(ctx.ws, selectedIds)
          : await fetchAllExpenses(ctx.ws, params, (done, total) =>
              setProgress(`Buscando os lançamentos… ${done} de ${total}`),
            )
      if (rows.length === 0) {
        setError('Não há lançamentos para exportar com esta escolha.')
        return
      }
      setProgress(
        format === 'excel'
          ? 'Montando o arquivo Excel…'
          : format === 'pdf'
            ? 'Montando o PDF…'
            : 'Montando o CSV…',
      )
      // Let the progress text paint before the CPU-heavy part.
      await new Promise((r) => window.setTimeout(r, 30))
      const res =
        format === 'excel'
          ? await downloadExcel(ctx, scope, rows, {
              includeSummary: summary,
              includeBreakdowns: breakdowns,
              includeReceiptLinks: links,
              activeSheet: summary ? 'Resumo' : 'Lançamentos',
            })
          : format === 'pdf'
            ? await downloadPdf(ctx, scope, rows, {
                title: 'Relatório de lançamentos',
                summary,
                breakdowns,
                expenses: true,
              })
            : downloadCsv(ctx, rows)
      toast.show(
        `${res.fileName} baixado (${res.rows} ${res.rows === 1 ? 'lançamento' : 'lançamentos'}).`,
      )
      onClose()
    } catch (err) {
      setError(
        err instanceof ExportTooLargeError
          ? `São ${err.total} lançamentos, mais que o limite de ${MAX_EXPORT_ROWS} por arquivo. Reduza o período ou filtre por projeto.`
          : err instanceof PdfTooLargeError
            ? `São ${err.total} lançamentos, mais do que cabe num PDF legível (${PDF_MAX_ROWS}). Filtre mais ou baixe em Excel.`
            : friendlyError(err),
      )
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const radio = (on: boolean) => `${s.choice} ${on ? s.choiceOn : ''}`

  return (
    <div
      className={b.overlay}
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        ref={containerRef}
        className={b.dialog}
        style={{ maxWidth: 600, maxHeight: '92vh', overflow: 'auto' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 id={titleId} className={b.dialogTitle}>
              Exportar lançamentos
            </h2>
            <p className={b.help}>Escolha o que levar e em qual formato.</p>
          </div>
          <IconButton label="Fechar" onClick={onClose} disabled={busy}>
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>

        <fieldset className={s.group} disabled={busy}>
          <legend className={s.legend}>1. O que exportar</legend>
          <label className={radio(which === 'filter')}>
            <input
              type="radio"
              name="escopo"
              checked={which === 'filter'}
              onChange={() => setWhich('filter')}
            />
            <span>
              <span className={s.choiceTitle}>
                Todos do filtro atual · {filteredCount}{' '}
                {filteredCount === 1 ? 'lançamento' : 'lançamentos'}
              </span>
              <span className={s.choiceText}>{scopeText}</span>
            </span>
          </label>
          <label className={`${radio(which === 'selected')} ${hasSelection ? '' : s.choiceOff}`}>
            <input
              type="radio"
              name="escopo"
              checked={which === 'selected'}
              disabled={!hasSelection}
              onChange={() => setWhich('selected')}
            />
            <span>
              <span className={s.choiceTitle}>
                {hasSelection
                  ? `Só ${selectedIds.length === 1 ? 'o selecionado' : `os ${selectedIds.length} selecionados`}`
                  : 'Só os selecionados'}
              </span>
              <span className={s.choiceText}>
                {hasSelection
                  ? selectedSum
                    ? `Soma ${formatBRL(selectedSum)}`
                    : 'Itens marcados na lista'
                  : 'Marque lançamentos na lista para habilitar'}
              </span>
            </span>
          </label>
        </fieldset>

        <fieldset className={s.group} disabled={busy}>
          <legend className={s.legend}>2. Formato</legend>
          <div className={s.choices}>
            <label className={radio(format === 'excel')}>
              <input
                type="radio"
                name="formato"
                checked={format === 'excel'}
                onChange={() => setFormat('excel')}
              />
              <span>
                <span className={s.choiceTitle}>
                  Excel (.xlsx) <span className={s.badge}>Recomendado</span>
                </span>
                <span className={s.choiceText}>
                  Relatório pronto para apresentar: resumo com totais, cores, filtros e uma aba por
                  visão.
                </span>
              </span>
            </label>
            <label className={radio(format === 'pdf')}>
              <input
                type="radio"
                name="formato"
                checked={format === 'pdf'}
                onChange={() => setFormat('pdf')}
              />
              <span>
                <span className={s.choiceTitle}>PDF (.pdf)</span>
                <span className={s.choiceText}>
                  Documento organizado para ler, enviar ou imprimir: capa, indicadores, tabelas e
                  numeração de páginas.
                </span>
              </span>
            </label>
            <label className={radio(format === 'csv')}>
              <input
                type="radio"
                name="formato"
                checked={format === 'csv'}
                onChange={() => setFormat('csv')}
              />
              <span>
                <span className={s.choiceTitle}>CSV (.csv)</span>
                <span className={s.choiceText}>
                  Dados puros para outros sistemas. Usa ponto e vírgula e acentos corretos, abre
                  direto no Excel.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        {format === 'pdf' && (
          <fieldset className={s.group} disabled={busy}>
            <legend className={s.legend}>3. Incluir no PDF</legend>
            <label className={b.check}>
              <input
                type="checkbox"
                checked={summary}
                onChange={(e) => setSummary(e.target.checked)}
              />
              Indicadores e gráfico mensal
            </label>
            <label className={b.check}>
              <input
                type="checkbox"
                checked={breakdowns}
                onChange={(e) => setBreakdowns(e.target.checked)}
              />
              Orçamento por projeto e gasto por categoria
            </label>
            <p className={b.help}>
              A lista de lançamentos sempre vai no PDF, até {PDF_MAX_ROWS.toLocaleString('pt-BR')}{' '}
              linhas. Acima disso, use o Excel.
            </p>
          </fieldset>
        )}
        {format === 'excel' && (
          <fieldset className={s.group} disabled={busy}>
            <legend className={s.legend}>3. Incluir no Excel</legend>
            <label className={b.check}>
              <input
                type="checkbox"
                checked={summary}
                onChange={(e) => setSummary(e.target.checked)}
              />
              Aba “Resumo” com indicadores e gráfico
            </label>
            <label className={b.check}>
              <input
                type="checkbox"
                checked={breakdowns}
                onChange={(e) => setBreakdowns(e.target.checked)}
              />
              Abas por projeto, por categoria e mês a mês
            </label>
            <label className={b.check}>
              <input type="checkbox" checked={links} onChange={(e) => setLinks(e.target.checked)} />
              Links para os comprovantes (válidos por 7 dias)
            </label>
            {links && (
              <p className={b.help}>
                Quem receber o arquivo consegue abrir os comprovantes até os links vencerem. Envie
                só a quem pode vê-los.
              </p>
            )}
          </fieldset>
        )}
        {format === 'csv' && (
          <p className={b.help}>
            No CSV vai só a tabela de lançamentos, com as mesmas colunas da tela.
          </p>
        )}

        <div role="note" className={s.note}>
          <Info size={18} aria-hidden="true" />
          <span>
            O arquivo é gerado no seu navegador e baixado direto. Nada fica salvo em servidor, e só
            aparecem os projetos que o seu perfil pode ver.
          </span>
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

        <div className={b.dialogActions}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button loading={busy} onClick={() => void run()}>
            <Download size={16} aria-hidden="true" />
            {format === 'excel' ? 'Baixar Excel' : format === 'pdf' ? 'Baixar PDF' : 'Baixar CSV'}
          </Button>
        </div>
      </div>
    </div>
  )
}
