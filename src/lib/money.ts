import Decimal from 'decimal.js'

export type MoneyInput = string | number | Decimal | null | undefined

/** Converts database `numeric` strings (or numbers) into Decimal without float math. */
export function toDecimal(value: MoneyInput): Decimal {
  if (value === null || value === undefined || value === '') return new Decimal(0)
  return new Decimal(value)
}

/** Sums money values exactly. */
export function sumMoney(values: MoneyInput[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(toDecimal(v)), new Decimal(0))
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** "R$ 1.234,56". Rounds half up to cents; the Number conversion is for display only. */
export function formatBRL(value: MoneyInput): string {
  const cents = toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  return brl.format(cents.toNumber()).replace(/\u00a0/g, ' ')
}

/** part / total as a percentage with one decimal (0 when the total is 0). Exact decimal math. */
export function percentOf(part: MoneyInput, total: MoneyInput): Decimal {
  const t = toDecimal(total)
  if (t.isZero()) return new Decimal(0)
  return toDecimal(part).div(t).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
}

/** "72,0%" */
export function formatPct(value: MoneyInput): string {
  return `${toDecimal(value).toFixed(1).replace('.', ',')}%`
}

/** Parses an exchange rate such as "5,54" or "5.5412" (up to 4 decimals). Returns null when invalid. */
export function parseRate(input: string): Decimal | null {
  const cleaned = input.trim()
  if (!/^\d+([,.]\d{1,4})?$/.test(cleaned)) return null
  const rate = new Decimal(cleaned.replace(',', '.'))
  return rate.gt(0) ? rate : null
}

/** Amount in reais for display: USD is amount x rate rounded half up to cents (same as the database). */
export function toBRL(amount: Decimal, currency: 'BRL' | 'USD', rate: Decimal | null): Decimal {
  if (currency === 'BRL') return amount
  return amount.times(rate ?? 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
}

/** Formats a number for an input field in pt-BR without the currency symbol: "1.234,56". */
export function formatInputMoney(value: MoneyInput): string {
  const cents = toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  return cents
    .toNumber()
    .toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Parses user input such as "1.234,56", "1234,5" or "R$ 10". Returns null when invalid. */
export function parseBRL(input: string): Decimal | null {
  const cleaned = input.replace(/R\$|\s/g, '')
  if (cleaned === '' || !/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleaned))
    return null
  return new Decimal(cleaned.replace(/\./g, '').replace(',', '.'))
}
