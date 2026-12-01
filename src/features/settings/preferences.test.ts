import { describe, expect, it } from 'vitest'
import { aggregateVendors } from './api'
import { toValues, validatePreferences, type PreferencesValues } from './preferences'

const ok: PreferencesValues = {
  approvalRequired: true,
  limit: '5.000,00',
  alertPct: '70',
  usdRate: '5,54',
}

describe('preferences', () => {
  it('builds an exact payload', () => {
    const r = validatePreferences(ok)
    expect(r.ok && r.data).toEqual({
      approval_required: true,
      approval_limit: '5000.00',
      alert_pct: 70,
      default_usd_rate: '5.5400',
    })
  })

  it('reads database values back into the form format', () => {
    expect(
      toValues({
        approval_required: false,
        approval_limit: '12500.5',
        alert_pct: 85,
        default_usd_rate: '5.54',
      }),
    ).toEqual({ approvalRequired: false, limit: '12.500,50', alertPct: '85', usdRate: '5,54' })
  })

  it('rejects invalid values with a message for each field', () => {
    const r = validatePreferences({
      approvalRequired: true,
      limit: 'abc',
      alertPct: '0',
      usdRate: '0',
    })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.limit).toMatch(/valor em reais/)
      expect(r.errors.alertPct).toMatch(/1 a 100/)
      expect(r.errors.usdRate).toMatch(/cotação/)
    }
  })

  it.each(['101', '7.5', '', '-3', 'abc'])('rejects an alert of %j', (alertPct) => {
    expect(validatePreferences({ ...ok, alertPct }).ok).toBe(false)
  })

  it('accepts zero as the approval limit (everything needs approval)', () => {
    expect(validatePreferences({ ...ok, limit: '0,00' }).ok).toBe(true)
  })
})

describe('aggregateVendors', () => {
  it('counts expenses and sums exactly per vendor, ignoring rows without vendor', () => {
    const rows = aggregateVendors(
      [
        { id: 'v1', name: 'Vercel', default_currency: 'USD' },
        { id: 'v2', name: 'Figma', default_currency: 'BRL' },
      ],
      [
        { vendor_id: 'v1', amount_brl: '0.10' },
        { vendor_id: 'v1', amount_brl: 0.2 },
        { vendor_id: null, amount_brl: '999' },
      ],
    )
    expect(rows[0]?.expenses).toBe(2)
    expect(rows[0]?.total.toString()).toBe('0.3')
    expect(rows[1]?.expenses).toBe(0)
    expect(rows[1]?.total.toString()).toBe('0')
  })
})
