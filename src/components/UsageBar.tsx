import { formatPct } from '@/lib/money'
import s from './ui.module.css'

interface UsageBarProps {
  /** Realized share of the budget, 0-100. */
  realized: number
  /** "A pagar" share of the budget, 0-100 (drawn hatched, after the realized part). */
  payable: number
  /** Turns the bar orange from this realized percentage on. */
  alertAt?: number
  label: string
}

const clamp = (n: number) => Math.min(100, Math.max(0, n))

/** Budget bar. Color is never the only signal: the percentages are always printed by the caller. */
export function UsageBar({ realized, payable, alertAt, label }: UsageBarProps) {
  const hot = alertAt !== undefined && realized >= alertAt
  const r = clamp(realized)
  const p = clamp(Math.min(payable, 100 - r))
  return (
    <div role="img" aria-label={label} className={s.usage}>
      <div className={hot ? s.usageHot : s.usageFill} style={{ width: `${r}%` }} />
      <div className={hot ? s.usagePayHot : s.usagePay} style={{ width: `${p}%` }} />
    </div>
  )
}

export function UsageLegend({ realized, payable }: { realized: number; payable: number }) {
  return (
    <div className={s.legend}>
      <span className={s.legendItem}>
        <span className={s.swatchSolid} aria-hidden="true" />
        Realizado {formatPct(realized)}
      </span>
      <span className={s.legendItem}>
        <span className={s.swatchHatch} aria-hidden="true" />A pagar {formatPct(payable)}
      </span>
    </div>
  )
}
