import { useId } from 'react'
import { formatBRL, sumMoney, type MoneyInput } from '@/lib/money'
import s from './ui.module.css'

export interface ChartSeries {
  name: string
  /** CSS color for the bars and the legend swatch. */
  color: string
  /** Draw with diagonal hatching so the series is not told apart by color alone. */
  hatched?: boolean
  /** One value per category, as exact money strings or numbers. */
  values: MoneyInput[]
}

interface Props {
  title: string
  /** Text read by screen readers; the data table below is the full alternative. */
  summary: string
  categories: string[]
  series: ChartSeries[]
  /** Label of the first table column. */
  categoryHeader?: string
}

/** Rounds the axis maximum up to 1, 2, 2.5, 5 or 10 times a power of ten, for four even steps. */
export function niceScale(max: number): { max: number; step: number } {
  if (!Number.isFinite(max) || max <= 0) return { max: 4, step: 1 }
  const pow = 10 ** Math.floor(Math.log10(max))
  const unit = [1, 2, 2.5, 5, 10].find((m) => m * pow >= max) ?? 10
  const top = unit * pow
  return { max: top, step: top / 4 }
}

/** "25 mil", "1,2 mi", "0" */
export function formatAxis(n: number): string {
  if (n === 0) return '0'
  const trim = (v: number) => String(Number(v.toFixed(1))).replace('.', ',')
  if (n >= 1_000_000) return `${trim(n / 1_000_000)} mi`
  if (n >= 1_000) return `${trim(n / 1_000)} mil`
  return trim(n)
}

const W = 640
const H = 256
const LEFT = 56
const RIGHT = 12
const TOP = 16
const BASE = 220

const hatch = (color: string) =>
  `repeating-linear-gradient(135deg, ${color} 0 2px, var(--primary-border) 2px 4px)`

export function StackedBarChart({
  title,
  summary,
  categories,
  series,
  categoryHeader = 'Mês',
}: Props) {
  const uid = useId().replace(/:/g, '')
  const patternId = (i: number) => `hatch-${uid}-${i}`
  const totals = categories.map((_, i) => sumMoney(series.map((x) => x.values[i] ?? 0)))
  const { max, step } = niceScale(Math.max(0, ...totals.map((t) => t.toNumber())))
  const plotW = W - LEFT - RIGHT
  const slot = plotW / Math.max(categories.length, 1)
  const barW = Math.min(52, slot * 0.6)
  const y = (v: number) => BASE - (v / max) * (BASE - TOP)

  return (
    <div>
      <div className={s.chartLegend} aria-hidden="true">
        {series.map((x) => (
          <span key={x.name} className={s.chartLegendItem}>
            <span
              className={s.chartSwatch}
              style={{ background: x.hatched ? hatch(x.color) : x.color }}
            />
            {x.name}
          </span>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}. ${summary}`}
        className={s.chart}
      >
        <defs>
          {series.map((x, i) =>
            x.hatched ? (
              <pattern
                key={x.name}
                id={patternId(i)}
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="6" height="6" fill="var(--primary-border)" />
                <rect width="3" height="6" fill={x.color} />
              </pattern>
            ) : null,
          )}
        </defs>

        {Array.from({ length: 5 }, (_, i) => {
          const v = step * i
          return (
            <g key={i}>
              <line
                x1={LEFT}
                x2={W - RIGHT}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--line)"
                strokeWidth="1"
              />
              <text x={LEFT - 8} y={y(v) + 4} fontSize="11" fill="var(--text-3)" textAnchor="end">
                {formatAxis(v)}
              </text>
            </g>
          )
        })}

        {categories.map((label, i) => {
          const x0 = LEFT + slot * i + (slot - barW) / 2
          let acc = 0
          return (
            <g key={label}>
              {series.map((x, si) => {
                const v = Number(x.values[i] ?? 0)
                if (!(v > 0)) return null
                const top = y(acc + v)
                const h = y(acc) - top
                acc += v
                return (
                  <rect
                    key={x.name}
                    x={x0}
                    y={top}
                    width={barW}
                    height={Math.max(h, 1)}
                    rx={2}
                    fill={x.hatched ? `url(#${patternId(si)})` : x.color}
                  />
                )
              })}
              <text
                x={x0 + barW / 2}
                y={BASE + 22}
                fontSize="12"
                fill="var(--text-2)"
                textAnchor="middle"
              >
                {label}
              </text>
            </g>
          )
        })}
      </svg>

      <details className={s.chartDetails}>
        <summary>Ver os dados do gráfico em tabela</summary>
        <table className={s.chartTable}>
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col">{categoryHeader}</th>
              {series.map((x) => (
                <th key={x.name} scope="col" className={s.chartNum}>
                  {x.name}
                </th>
              ))}
              {series.length > 1 && (
                <th scope="col" className={s.chartNum}>
                  Total
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {categories.map((label, i) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {series.map((x) => (
                  <td key={x.name} className={s.chartNum}>
                    {formatBRL(x.values[i] ?? 0)}
                  </td>
                ))}
                {series.length > 1 && <td className={s.chartNum}>{formatBRL(totals[i])}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
