import { formatInputMoney, parseBRL, parseRate } from '@/lib/money'
import type { Settings, SettingsPayload } from './api'

export interface PreferencesValues {
  approvalRequired: boolean
  limit: string
  alertPct: string
  usdRate: string
}

export type PreferencesErrors = Partial<Record<'limit' | 'alertPct' | 'usdRate', string>>

export function toValues(s: Settings): PreferencesValues {
  return {
    approvalRequired: s.approval_required,
    limit: formatInputMoney(s.approval_limit),
    alertPct: String(s.alert_pct),
    usdRate: formatInputMoney(s.default_usd_rate),
  }
}

/** Validates what the form holds and builds the exact payload (money as strings, never floats). */
export function validatePreferences(
  v: PreferencesValues,
): { ok: true; data: SettingsPayload } | { ok: false; errors: PreferencesErrors } {
  const errors: PreferencesErrors = {}
  const limit = parseBRL(v.limit)
  if (!limit) errors.limit = 'Informe um valor em reais, por exemplo 5.000,00.'
  else if (limit.gt(999_999_999.99)) errors.limit = 'O valor é alto demais.'

  const pct = Number(v.alertPct)
  if (!/^\d{1,3}$/.test(v.alertPct.trim()) || pct < 1 || pct > 100) {
    errors.alertPct = 'Use um número inteiro de 1 a 100.'
  }

  const rate = parseRate(v.usdRate)
  if (!rate) errors.usdRate = 'Informe a cotação, por exemplo 5,54.'
  else if (rate.gte(1_000_000)) errors.usdRate = 'O valor é alto demais.'

  if (Object.keys(errors).length > 0 || !limit || !rate) return { ok: false, errors }
  return {
    ok: true,
    data: {
      approval_required: v.approvalRequired,
      approval_limit: limit.toFixed(2),
      alert_pct: pct,
      default_usd_rate: rate.toFixed(4),
    },
  }
}
