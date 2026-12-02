import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Download, Plus } from 'lucide-react'
import { PageHeader } from '@/app/Shell'
import { Button } from '@/components/Button'
import { Skeleton } from '@/components/Skeleton'
import { StackedBarChart } from '@/components/StackedBarChart'
import b from '@/components/ui.module.css'
import { PERIOD_LABEL, formatPeriod, periodRange, type PeriodPreset } from '@/lib/dates'
import { friendlyError } from '@/lib/errors'
import { formatBRL, formatPct, percentOf, sumMoney, toDecimal } from '@/lib/money'
import { useLookups } from '@/features/expenses/hooks'
import { canCreate } from '@/features/expenses/permissions'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import type { DashboardFilter } from './api'
import { useByCategory, useByMonth, useByProject, useKpis } from './hooks'
import { DASHBOARD_PERIODS, formatAgo, monthLabel, spansYears } from './labels'
import s from './dashboard.module.css'

type AlertTone = 'warn' | 'err' | 'info'

interface AlertItem {
  key: string
  tone: AlertTone
  title: string
  text: string
  to: string
  cta: string
}

const TONE_CLASS: Record<AlertTone, string> = {
  warn: s.alertWarn ?? '',
  err: s.alertErr ?? '',
  info: s.alertInfo ?? '',
}

function ErrorBox({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert">
      <p className={b.error}>{friendlyError(error)}</p>
      <Button variant="secondary" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}

export function DashboardPage() {
  const { current, user } = useWorkspace()
  const ws = current.id
  const [params, setParams] = useSearchParams()
  const periodParam = params.get('periodo')
  const period = (DASHBOARD_PERIODS as string[]).includes(periodParam ?? '')
    ? (periodParam as PeriodPreset)
    : 'ano'
  const project = params.get('projeto') ?? ''

  const filter = useMemo<DashboardFilter>(() => {
    const { from, to } = periodRange(period)
    return { from: from ?? '2000-01-01', to: to ?? '2100-12-31', project }
  }, [period, project])

  const lookups = useLookups(ws)
  const kpis = useKpis(ws, filter)
  const byMonth = useByMonth(ws, filter)
  const byCategory = useByCategory(ws, filter)
  const byProject = useByProject(ws, filter)
  const alertAt = lookups.data?.settings.alert_pct ?? 70
  const mayCreate = canCreate({ role: current.role, userId: user.id, archived: current.archived })

  // "Updated X ago" keeps ticking so the person can tell how fresh the numbers are.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  function setFilter(patch: { periodo?: string; projeto?: string }) {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '' || (k === 'periodo' && v === 'ano')) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  const k = kpis.data
  const projectsOver = (byProject.data ?? []).filter(
    (p) => Number(p.orcamento) > 0 && Number(p.uso_pct) >= alertAt,
  )

  const alerts: AlertItem[] = []
  if (k && k.atrasados_qtd > 0) {
    alerts.push({
      key: 'late',
      tone: 'err',
      title: `${k.atrasados_qtd} ${k.atrasados_qtd === 1 ? 'lançamento atrasado' : 'lançamentos atrasados'}`,
      text: `${formatBRL(k.atrasados_valor)} com vencimento já passado.`,
      to: `/e/${ws}/lancamentos?status=atrasado`,
      cta: 'Ver atrasados',
    })
  }
  for (const p of projectsOver.slice(0, 2)) {
    alerts.push({
      key: `proj-${p.project_id}`,
      tone: 'warn',
      title: `${p.project_name} está em ${formatPct(p.uso_pct)} do orçamento`,
      text: `O alerta começa em ${alertAt}%. Saldo disponível: ${formatBRL(p.saldo)}.`,
      to: `/e/${ws}/projetos/${p.project_id}`,
      cta: 'Ver o projeto',
    })
  }
  if (k && k.sem_comprovante_qtd > 0) {
    alerts.push({
      key: 'receipt',
      tone: 'warn',
      title: `${k.sem_comprovante_qtd} ${k.sem_comprovante_qtd === 1 ? 'lançamento sem comprovante' : 'lançamentos sem comprovante'}`,
      text: 'Anexe a nota ou o recibo para manter o registro completo.',
      to: `/e/${ws}/lancamentos`,
      cta: 'Ver lançamentos',
    })
  }
  if (k && k.em_aprovacao_qtd > 0) {
    alerts.push({
      key: 'approval',
      tone: 'info',
      title: `${k.em_aprovacao_qtd} ${k.em_aprovacao_qtd === 1 ? 'pedido em aprovação' : 'pedidos em aprovação'}`,
      text: `${formatBRL(k.em_aprovacao)} ainda não entram em realizado nem em a pagar.`,
      to:
        current.role === 'leitor'
          ? `/e/${ws}/lancamentos?status=em_aprovacao`
          : `/e/${ws}/aprovacoes`,
      cta: current.role === 'leitor' ? 'Ver pedidos' : 'Abrir aprovações',
    })
  }

  const monthRows = byMonth.data ?? []
  const showYear = spansYears(monthRows)
  const monthLabels = monthRows.map((m) => monthLabel(m.month, { showYear }))

  const categories = (byCategory.data ?? [])
    .filter((c) => Number(c.realizado) > 0)
    .sort((a, c) => Number(c.realizado) - Number(a.realizado))
  const categoryTotal = sumMoney(categories.map((c) => c.realizado))
  const topShare = categories[0] ? Number(percentOf(categories[0].realizado, categoryTotal)) : 0

  const projectRows = (byProject.data ?? [])
    .slice()
    .sort((a, c) => Number(c.orcamento) - Number(a.orcamento))
  const realizedPct = k ? percentOf(k.realizado, k.orcamento) : toDecimal(0)
  const range = periodRange(period)

  return (
    <>
      <PageHeader
        title="Visão geral"
        subtitle={`Período: ${formatPeriod(range.from, range.to) || PERIOD_LABEL[period]} · atualizado ${formatAgo(kpis.dataUpdatedAt, now)}`}
        actions={
          <div className={s.filters}>
            <select
              aria-label="Projeto"
              className={s.select}
              value={project}
              onChange={(e) => setFilter({ projeto: e.target.value })}
            >
              <option value="">Todos os projetos</option>
              {lookups.data?.projects
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <select
              aria-label="Período"
              className={s.select}
              value={period}
              onChange={(e) => setFilter({ periodo: e.target.value })}
            >
              {DASHBOARD_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PERIOD_LABEL[p]}
                </option>
              ))}
            </select>
            <Link
              to={`/e/${ws}/relatorios?de=${range.from ?? ''}&ate=${range.to ?? ''}${project ? `&projeto=${project}` : ''}`}
              className={`${b.btn} ${b.secondary}`}
            >
              <Download size={16} aria-hidden="true" />
              Exportar
            </Link>
            {mayCreate && (
              <Link to={`/e/${ws}/lancamentos/novo`} className={`${b.btn} ${b.primary}`}>
                <Plus size={16} aria-hidden="true" />
                Novo lançamento
              </Link>
            )}
          </div>
        }
      />

      <section aria-label="Indicadores" className={s.kpis}>
        {kpis.isPending ? (
          <>
            <Skeleton height={110} />
            <Skeleton height={110} />
            <Skeleton height={110} />
            <Skeleton height={110} />
          </>
        ) : kpis.isError ? (
          <ErrorBox error={kpis.error} onRetry={() => void kpis.refetch()} />
        ) : (
          k && (
            <>
              <div className={s.kpi}>
                <span className={s.kpiLabel}>Orçamento</span>
                <span className={s.kpiValue}>{formatBRL(k.orcamento)}</span>
                <span className={s.kpiSub}>projetos ativos no período</span>
              </div>
              <div className={s.kpi}>
                <span className={s.kpiLabel}>Realizado</span>
                <span className={s.kpiValue}>{formatBRL(k.realizado)}</span>
                <span className={s.kpiSub}>{formatPct(realizedPct)} do orçamento</span>
              </div>
              <div className={s.kpi}>
                <span className={s.kpiLabel}>A pagar</span>
                <span className={`${s.kpiValue} ${s.warn}`}>{formatBRL(k.a_pagar)}</span>
                <span className={s.kpiSub}>
                  {k.atrasados_qtd > 0
                    ? `${k.atrasados_qtd} ${k.atrasados_qtd === 1 ? 'atrasado' : 'atrasados'} · ${formatBRL(k.atrasados_valor)}`
                    : 'nenhum atrasado'}
                </span>
              </div>
              <div className={s.kpi}>
                <span className={s.kpiLabel}>Saldo disponível</span>
                <span className={`${s.kpiValue} ${toDecimal(k.saldo).isNegative() ? s.err : s.ok}`}>
                  {formatBRL(k.saldo)}
                </span>
                <span className={s.kpiSub}>orçamento − realizado − a pagar</span>
              </div>
            </>
          )
        )}
      </section>
      <details className={s.how}>
        <summary>Como estes números são calculados</summary>
        <p>
          <strong>Realizado</strong> = lançamentos com status Pago. <strong>A pagar</strong> =
          lançamentos A pagar e Atrasados. <strong>Saldo disponível</strong> = orçamento − realizado
          − a pagar. <strong>Em aprovação</strong> não entra em nenhum dos três. Tudo dentro do
          período e dos projetos filtrados, sempre em reais.
        </p>
      </details>

      <div className={s.row}>
        <section className={`${s.panel} ${s.wide}`} aria-labelledby="month-title">
          <div className={s.panelHead}>
            <h2 id="month-title" className={s.h2}>
              Gasto mensal
            </h2>
          </div>
          {byMonth.isPending ? (
            <Skeleton ratio="2 / 1" />
          ) : byMonth.isError ? (
            <ErrorBox error={byMonth.error} onRetry={() => void byMonth.refetch()} />
          ) : (
            <StackedBarChart
              title="Gasto mensal"
              summary={`Realizado e a pagar em ${monthRows.length} ${monthRows.length === 1 ? 'mês' : 'meses'}.`}
              categories={monthLabels}
              series={[
                {
                  name: 'Realizado',
                  color: 'var(--primary)',
                  values: monthRows.map((m) => m.realizado),
                },
                {
                  name: 'A pagar',
                  color: 'var(--primary)',
                  hatched: true,
                  values: monthRows.map((m) => m.a_pagar),
                },
              ]}
            />
          )}
        </section>

        <section className={`${s.panel} ${s.narrow}`} aria-labelledby="attn-title">
          <h2 id="attn-title" className={s.h2}>
            Precisa de atenção
          </h2>
          {kpis.isPending || byProject.isPending ? (
            <Skeleton height={140} />
          ) : alerts.length === 0 ? (
            <div className={`${s.alert} ${s.alertOk}`} role="status">
              <CheckCircle2 size={20} aria-hidden="true" />
              <div className={s.alertBody}>
                <span className={s.alertTitle}>Tudo certo por aqui</span>
                <span className={s.alertText}>
                  Nada atrasado, nenhum projeto no limite e nenhum pedido esperando.
                </span>
              </div>
            </div>
          ) : (
            alerts.map((a) => (
              <div key={a.key} className={`${s.alert} ${TONE_CLASS[a.tone]}`}>
                <AlertTriangle size={20} aria-hidden="true" />
                <div className={s.alertBody}>
                  <span className={s.alertTitle}>{a.title}</span>
                  <span className={s.alertText}>{a.text}</span>
                  <Link to={a.to} className={s.alertCta}>
                    {a.cta}
                  </Link>
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      <div className={s.row}>
        <section className={`${s.panel} ${s.mid}`} aria-labelledby="cat-title">
          <h2 id="cat-title" className={s.h2}>
            Gasto por categoria
          </h2>
          {byCategory.isPending ? (
            <Skeleton height={160} />
          ) : byCategory.isError ? (
            <ErrorBox error={byCategory.error} onRetry={() => void byCategory.refetch()} />
          ) : categories.length === 0 ? (
            <p className={s.muted}>Ainda não há gastos realizados neste período.</p>
          ) : (
            categories.map((c) => {
              const share = percentOf(c.realizado, categoryTotal)
              return (
                <div key={c.category_id} className={s.catRow}>
                  <div className={s.catTop}>
                    <span className={s.catName}>{c.category_name}</span>
                    <span className={s.catValue}>
                      {formatBRL(c.realizado)}{' '}
                      <span className={s.catShare}>· {formatPct(share)}</span>
                    </span>
                  </div>
                  <div className={s.track} aria-hidden="true">
                    <div
                      className={s.fill}
                      style={{ width: `${topShare > 0 ? (Number(share) / topShare) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              )
            })
          )}
        </section>

        <section className={`${s.panel} ${s.wide}`} aria-labelledby="proj-title">
          <div className={s.panelHead}>
            <h2 id="proj-title" className={s.h2}>
              Orçamento por projeto
            </h2>
            <Link to={`/e/${ws}/projetos`} className="tapLink" style={{ fontWeight: 600 }}>
              Ver projetos
            </Link>
          </div>
          {byProject.isPending ? (
            <Skeleton height={160} />
          ) : byProject.isError ? (
            <ErrorBox error={byProject.error} onRetry={() => void byProject.refetch()} />
          ) : projectRows.length === 0 ? (
            <p className={s.muted}>Nenhum projeto ativo ainda.</p>
          ) : (
            <div
              className={s.tableWrap}
              tabIndex={0}
              role="region"
              aria-label="Tabela com rolagem horizontal"
            >
              <table className={`${s.table} rtable`}>
                <caption className="sr-only">Orçamento e realizado por projeto</caption>
                <thead>
                  <tr>
                    <th scope="col">Projeto</th>
                    <th scope="col" className={s.right}>
                      Orçamento
                    </th>
                    <th scope="col" className={s.right}>
                      Realizado
                    </th>
                    <th scope="col" className={s.useCell}>
                      Uso do orçamento
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {projectRows.map((p) => {
                    const uso = Number(p.uso_pct)
                    const hot = Number(p.orcamento) > 0 && uso >= alertAt
                    return (
                      <tr key={p.project_id}>
                        <td data-label="">
                          <Link
                            to={`/e/${ws}/projetos/${p.project_id}`}
                            className={s.strong}
                            style={{ color: 'var(--text)' }}
                          >
                            {p.project_name}
                          </Link>
                        </td>
                        <td className={`${s.right} ${s.num} ${s.muted}`} data-label="Orçamento">
                          {formatBRL(p.orcamento)}
                        </td>
                        <td className={`${s.right} ${s.num}`} data-label="Realizado">
                          {formatBRL(p.realizado)}
                        </td>
                        <td className={s.useCell} data-label="Uso do orçamento">
                          <div className={s.useBar}>
                            <div className={s.track} aria-hidden="true">
                              <div
                                className={`${s.fill} ${hot ? s.fillHot : ''}`}
                                style={{ width: `${Math.min(100, uso)}%` }}
                              />
                            </div>
                            <span className={`${s.pct} ${hot ? s.warn : ''}`}>
                              {formatPct(uso)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
