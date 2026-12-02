import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Download } from 'lucide-react'
import { PageHeader } from '@/app/Shell'
import { ROLE_LABEL } from '@/app/nav'
import { Button } from '@/components/Button'
import { Skeleton } from '@/components/Skeleton'
import { StackedBarChart, type ChartSeries } from '@/components/StackedBarChart'
import { StatusChip } from '@/components/StatusChip'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { PERIOD_LABEL, formatDate, periodRange, type PeriodPreset } from '@/lib/dates'
import { portfolioFileName, saveBlob } from '@/lib/export/files'
import { friendlyError } from '@/lib/errors'
import { count } from '@/lib/plural'
import { formatBRL, formatPct, percentOf, sumMoney, toDecimal } from '@/lib/money'
import { DASHBOARD_PERIODS, monthLabel, spansYears } from '@/features/dashboard/labels'
import { workspaceColor, workspaceInitials } from '@/features/workspaces/avatar'
import { Picture } from '@/components/Picture'
import { useAccount } from '@/features/workspaces/hooks'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import { rememberWorkspace } from '@/features/workspaces/gate'
import type { OverviewRow } from './api'
import { useOverview, useSpaceMonths, useThresholds } from './hooks'
import s from './portfolio.module.css'

const DEFAULT_ALERT = 70

type Tone = 'err' | 'warn' | 'info'
interface AlertItem {
  key: string
  tone: Tone
  title: string
  text: string
  to: string
  cta: string
}
const TONE: Record<Tone, string> = {
  err: s.alertErr ?? '',
  warn: s.alertWarn ?? '',
  info: s.alertInfo ?? '',
}

function names(rows: OverviewRow[]): string {
  return rows.map((r) => r.workspace_name).join(', ')
}

export function PortfolioPage() {
  const [params, setParams] = useSearchParams()
  const periodParam = params.get('periodo')
  const period = (DASHBOARD_PERIODS as string[]).includes(periodParam ?? '')
    ? (periodParam as PeriodPreset)
    : 'ano'
  const filter = useMemo(() => {
    const { from, to } = periodRange(period)
    return { from: from ?? '2000-01-01', to: to ?? '2100-12-31' }
  }, [period])

  const overview = useOverview(filter)
  const rows = useMemo(() => overview.data ?? [], [overview.data])
  const ids = useMemo(() => rows.map((r) => r.workspace_id), [rows])
  const months = useSpaceMonths(ids, filter)
  const thresholds = useThresholds(ids)

  const totals = useMemo(() => {
    const orcamento = sumMoney(rows.map((r) => r.orcamento))
    const realizado = sumMoney(rows.map((r) => r.realizado))
    const aPagar = sumMoney(rows.map((r) => r.a_pagar))
    return {
      orcamento,
      realizado,
      aPagar,
      saldo: sumMoney(rows.map((r) => r.saldo)),
      uso: percentOf(realizado, orcamento),
      atrasados: rows.reduce((n, r) => n + r.atrasados_qtd, 0),
      emAprovacao: rows.reduce((n, r) => n + r.em_aprovacao_qtd, 0),
    }
  }, [rows])

  function setPeriod(value: string) {
    const next = new URLSearchParams(params)
    if (value === 'ano') next.delete('periodo')
    else next.set('periodo', value)
    setParams(next, { replace: true })
  }

  const { user } = useWorkspace()
  const account = useAccount()
  const logoOf = (id: string) => account.data?.spaces.find((x) => x.id === id)?.logo_path
  const toast = useToast()
  const [exporting, setExporting] = useState(false)

  /** One Excel file with the same numbers as the screen: Resumo and Espaços. */
  async function exportPortfolio() {
    setExporting(true)
    try {
      const { buildPortfolioWorkbook, workbookToBlob } = await import('@/lib/export/excel')
      const range = periodRange(period)
      const wb = await buildPortfolioWorkbook({
        generatedBy: user.name,
        generatedAt: new Date(),
        periodLabel: `${formatDate(range.from)} a ${formatDate(range.to)}`,
        alertPct: DEFAULT_ALERT,
        spaces: rows.map((r) => ({
          name: r.workspace_name,
          role: ROLE_LABEL[r.my_role],
          orcamento: r.orcamento,
          realizado: r.realizado,
          aPagar: r.a_pagar,
          atrasados: r.atrasados_qtd,
          emAprovacao: r.em_aprovacao_qtd,
          projetos: r.projetos_qtd,
        })),
      })
      const name = portfolioFileName()
      saveBlob(await workbookToBlob(wb), name)
      toast.show(`${name} baixado.`)
    } catch (err) {
      toast.show(friendlyError(err))
    } finally {
      setExporting(false)
    }
  }

  const alertOf = (id: string) => thresholds.data?.[id] ?? DEFAULT_ALERT
  const over = rows.filter(
    (r) => Number(r.orcamento) > 0 && Number(r.uso_pct) >= alertOf(r.workspace_id),
  )
  const late = rows.filter((r) => r.atrasados_qtd > 0)
  const pending = rows.filter((r) => r.em_aprovacao_qtd > 0)

  const alerts: AlertItem[] = []
  if (late.length > 0) {
    alerts.push({
      key: 'late',
      tone: 'err',
      title: `${totals.atrasados} ${totals.atrasados === 1 ? 'lançamento atrasado' : 'lançamentos atrasados'} em ${late.length} ${late.length === 1 ? 'espaço' : 'espaços'}`,
      text: names(late),
      to: `/e/${late[0]?.workspace_id}/lancamentos?status=atrasado`,
      cta: late.length === 1 ? 'Ver atrasados' : `Ver atrasados em ${late[0]?.workspace_name}`,
    })
  }
  if (over.length > 0) {
    alerts.push({
      key: 'over',
      tone: 'warn',
      title: `${over.length} ${over.length === 1 ? 'espaço' : 'espaços'} no limite do orçamento`,
      text: over.map((r) => `${r.workspace_name} (${formatPct(r.uso_pct)})`).join(', '),
      to: `/e/${over[0]?.workspace_id}/projetos`,
      cta: `Ver projetos de ${over[0]?.workspace_name}`,
    })
  }
  if (pending.length > 0) {
    alerts.push({
      key: 'pending',
      tone: 'info',
      title: `${totals.emAprovacao} ${totals.emAprovacao === 1 ? 'pedido em aprovação' : 'pedidos em aprovação'}`,
      text: pending.map((r) => `${r.workspace_name}: ${r.em_aprovacao_qtd}`).join(' · '),
      to: `/e/${pending[0]?.workspace_id}/aprovacoes`,
      cta: `Abrir aprovações de ${pending[0]?.workspace_name}`,
    })
  }

  // Chart: realized per month, stacked by workspace (same colors as the avatars).
  const monthsReady = ids.length > 0 && months.every((m) => m.isSuccess)
  const monthsError = months.find((m) => m.isError)
  const base = months[0]?.data ?? []
  const labels = base.map((m) => monthLabel(m.month, { showYear: spansYears(base) }))
  const series: ChartSeries[] = rows.map((r, i) => ({
    name: r.workspace_name,
    color: workspaceColor(r.workspace_id),
    values: (months[i]?.data ?? []).map((m) => m.realizado),
  }))

  const ranked = rows
    .slice()
    .sort((a, c) => Number(c.realizado) - Number(a.realizado))
    .filter((r) => Number(r.realizado) > 0)

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Portfólio"
        subtitle={
          overview.isSuccess
            ? `Visão consolidada ${rows.length === 1 ? 'do espaço' : `dos ${rows.length} espaços`} de que você participa · valores em R$`
            : 'Visão consolidada dos espaços de que você participa · valores em R$'
        }
        actions={
          <div className={s.filters}>
            <select
              aria-label="Período"
              className={s.select}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {DASHBOARD_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABEL[p]}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              loading={exporting}
              disabled={!overview.isSuccess || rows.length === 0}
              onClick={() => void exportPortfolio()}
            >
              <Download size={16} aria-hidden="true" />
              Exportar
            </Button>
          </div>
        }
      />

      <section aria-label="Indicadores consolidados" className={s.kpis}>
        {overview.isPending ? (
          <>
            <Skeleton height={110} />
            <Skeleton height={110} />
            <Skeleton height={110} />
            <Skeleton height={110} />
          </>
        ) : overview.isError ? (
          <div role="alert">
            <p className={b.error}>{friendlyError(overview.error)}</p>
            <Button variant="secondary" onClick={() => void overview.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          <>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>Orçamento</span>
              <span className={s.kpiValue}>{formatBRL(totals.orcamento)}</span>
              <span className={s.kpiSub}>projetos ativos de todos os espaços</span>
            </div>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>Realizado</span>
              <span className={s.kpiValue}>{formatBRL(totals.realizado)}</span>
              <span className={s.kpiSub}>{formatPct(totals.uso)} do orçamento</span>
            </div>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>A pagar</span>
              <span className={`${s.kpiValue} ${s.warn}`}>{formatBRL(totals.aPagar)}</span>
              <span className={s.kpiSub}>
                {totals.atrasados > 0
                  ? count(totals.atrasados, 'atrasado', 'atrasados')
                  : 'nenhum atrasado'}
              </span>
            </div>
            <div className={s.kpi}>
              <span className={s.kpiLabel}>Saldo disponível</span>
              <span
                className={`${s.kpiValue} ${toDecimal(totals.saldo).isNegative() ? s.err : s.ok}`}
              >
                {formatBRL(totals.saldo)}
              </span>
              <span className={s.kpiSub}>orçamento − realizado − a pagar</span>
            </div>
          </>
        )}
      </section>
      <details className={s.how}>
        <summary>Como estes números são calculados</summary>
        <p>
          Soma dos espaços de que você participa, no período escolhido. Cada espaço mantém as
          próprias regras: <strong>Realizado</strong> = pago, <strong>A pagar</strong> = a pagar e
          atrasados, <strong>Saldo</strong> = orçamento − realizado − a pagar. Lançamentos em dólar
          entram convertidos para reais pela cotação de cada lançamento. Espaços arquivados ficam de
          fora.
        </p>
      </details>

      {alerts.length > 0 && (
        <section aria-label="Precisa de atenção" className={s.alerts}>
          {alerts.map((a) => (
            <div key={a.key} className={`${s.alert} ${TONE[a.tone]}`}>
              <AlertTriangle size={20} aria-hidden="true" />
              <div className={s.alertBody}>
                <span className={s.alertTitle}>{a.title}</span>
                <span className={s.alertText}>{a.text}</span>
                <Link
                  to={a.to}
                  className={s.alertCta}
                  onClick={() => rememberWorkspace(a.to.split('/')[2] ?? '')}
                >
                  {a.cta}
                </Link>
              </div>
            </div>
          ))}
        </section>
      )}

      <div className={s.row}>
        <section className={`${s.panel} ${s.wide}`} aria-labelledby="pm-title">
          <h2 id="pm-title" className={s.h2} style={{ marginBottom: 16 }}>
            Gasto realizado por mês
          </h2>
          {overview.isPending || (ids.length > 0 && !monthsReady && !monthsError) ? (
            <Skeleton height={240} />
          ) : monthsError ? (
            <p role="alert" className={b.error}>
              {friendlyError(monthsError.error)}
            </p>
          ) : rows.length === 0 ? (
            <p className={s.muted}>Nenhum espaço ativo para mostrar.</p>
          ) : (
            <StackedBarChart
              title="Gasto realizado por mês e por espaço"
              summary={`Realizado em ${labels.length} ${labels.length === 1 ? 'mês' : 'meses'}, somando ${rows.length} ${rows.length === 1 ? 'espaço' : 'espaços'}.`}
              categories={labels}
              series={series}
            />
          )}
        </section>

        <section className={`${s.panel} ${s.narrow}`} aria-labelledby="share-title">
          <h2 id="share-title" className={s.h2}>
            Quem mais gasta
          </h2>
          <p className={s.sub}>Participação no total realizado</p>
          {ranked.length === 0 ? (
            <p className={s.muted}>Ainda não há gastos realizados neste período.</p>
          ) : (
            ranked.map((r) => {
              const share = percentOf(r.realizado, totals.realizado)
              return (
                <div key={r.workspace_id} className={s.shareRow}>
                  <div className={s.shareTop}>
                    <span className={s.shareName}>{r.workspace_name}</span>
                    <span className={s.strong}>{formatPct(share)}</span>
                  </div>
                  <div className={s.track} aria-hidden="true">
                    <div
                      className={s.fill}
                      style={{
                        width: `${Number(share)}%`,
                        background: workspaceColor(r.workspace_id),
                      }}
                    />
                  </div>
                  <span className={s.shareValue}>{formatBRL(r.realizado)}</span>
                </div>
              )
            })
          )}
        </section>
      </div>

      <section className={`${s.panel} ${s.spaces}`} aria-labelledby="sp-title">
        <div className={s.spacesHead}>
          <h2 id="sp-title" className={s.h2}>
            Espaços
          </h2>
          <Link to="/espacos" className="tapLink" style={{ fontWeight: 600 }}>
            Gerenciar espaços
          </Link>
        </div>
        {overview.isPending ? (
          <div style={{ padding: '0 24px 24px' }}>
            <Skeleton height={120} />
          </div>
        ) : rows.length === 0 ? (
          <p className={s.muted} style={{ padding: '0 24px 24px' }}>
            Você não participa de nenhum espaço ativo.
          </p>
        ) : (
          <>
            <div
              className={s.tableWrap}
              tabIndex={0}
              role="region"
              aria-label="Tabela com rolagem horizontal"
            >
              <table className={s.table}>
                <caption className="sr-only">
                  Espaços de que você participa, com orçamento e uso
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Espaço</th>
                    <th scope="col" className={s.right}>
                      Orçamento
                    </th>
                    <th scope="col" className={s.right}>
                      Realizado
                    </th>
                    <th scope="col" className={s.right}>
                      A pagar
                    </th>
                    <th scope="col" className={s.right}>
                      Saldo
                    </th>
                    <th scope="col">Uso</th>
                    <th scope="col">Atenção</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const hot =
                      Number(r.orcamento) > 0 && Number(r.uso_pct) >= alertOf(r.workspace_id)
                    return (
                      <tr key={r.workspace_id}>
                        <td>
                          <div className={s.spaceCell}>
                            <span
                              className={s.avatar}
                              style={{ background: workspaceColor(r.workspace_id) }}
                              aria-hidden="true"
                            >
                              <Picture
                                path={logoOf(r.workspace_id)}
                                initials={workspaceInitials(r.workspace_name)}
                              />
                            </span>
                            <div>
                              <Link
                                to={`/e/${r.workspace_id}`}
                                className={s.spaceName}
                                onClick={() => rememberWorkspace(r.workspace_id)}
                              >
                                {r.workspace_name}
                              </Link>
                              <div className={s.role}>
                                {ROLE_LABEL[r.my_role]} · {r.projetos_qtd}{' '}
                                {r.projetos_qtd === 1 ? 'projeto' : 'projetos'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={`${s.right} ${s.muted}`}>{formatBRL(r.orcamento)}</td>
                        <td className={s.right}>{formatBRL(r.realizado)}</td>
                        <td className={s.right}>{formatBRL(r.a_pagar)}</td>
                        <td
                          className={`${s.right} ${toDecimal(r.saldo).isNegative() ? s.err : s.ok}`}
                        >
                          {formatBRL(r.saldo)}
                        </td>
                        <td>
                          <div className={s.use}>
                            <div className={s.track} aria-hidden="true">
                              <div
                                className={s.fill}
                                style={{
                                  width: `${Math.min(100, Number(r.uso_pct))}%`,
                                  background: hot ? 'var(--warn)' : 'var(--primary)',
                                }}
                              />
                            </div>
                            <span className={`${s.pct} ${hot ? s.warn : ''}`}>
                              {formatPct(r.uso_pct)}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className={s.badges}>
                            {r.atrasados_qtd > 0 && (
                              <StatusChip
                                status="atrasado"
                                label={count(r.atrasados_qtd, 'atrasado', 'atrasados')}
                              />
                            )}
                            {r.em_aprovacao_qtd > 0 && (
                              <StatusChip
                                status="em_aprovacao"
                                label={`${r.em_aprovacao_qtd} em aprovação`}
                              />
                            )}
                            {r.atrasados_qtd === 0 && r.em_aprovacao_qtd === 0 && (
                              <span className={s.muted}>—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className={s.cards} role="list" aria-label="Espaços de que você participa">
              {rows.map((r) => (
                <article key={r.workspace_id} role="listitem" className={s.card}>
                  <div className={s.spaceCell}>
                    <span
                      className={s.avatar}
                      style={{ background: workspaceColor(r.workspace_id) }}
                      aria-hidden="true"
                    >
                      <Picture
                        path={logoOf(r.workspace_id)}
                        initials={workspaceInitials(r.workspace_name)}
                      />
                    </span>
                    <div>
                      <Link
                        to={`/e/${r.workspace_id}`}
                        className={s.spaceName}
                        onClick={() => rememberWorkspace(r.workspace_id)}
                      >
                        {r.workspace_name}
                      </Link>
                      <div className={s.role}>{ROLE_LABEL[r.my_role]}</div>
                    </div>
                  </div>
                  <dl className={s.cardStats}>
                    <div>
                      <dt>Orçamento</dt>
                      <dd>{formatBRL(r.orcamento)}</dd>
                    </div>
                    <div>
                      <dt>Realizado</dt>
                      <dd>
                        {formatBRL(r.realizado)} · {formatPct(r.uso_pct)}
                      </dd>
                    </div>
                    <div>
                      <dt>A pagar</dt>
                      <dd>{formatBRL(r.a_pagar)}</dd>
                    </div>
                    <div>
                      <dt>Saldo</dt>
                      <dd>{formatBRL(r.saldo)}</dd>
                    </div>
                  </dl>
                  {(r.atrasados_qtd > 0 || r.em_aprovacao_qtd > 0) && (
                    <div className={s.badges}>
                      {r.atrasados_qtd > 0 && (
                        <StatusChip
                          status="atrasado"
                          label={count(r.atrasados_qtd, 'atrasado', 'atrasados')}
                        />
                      )}
                      {r.em_aprovacao_qtd > 0 && (
                        <StatusChip
                          status="em_aprovacao"
                          label={`${r.em_aprovacao_qtd} em aprovação`}
                        />
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  )
}
