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

/** Parses user input such as "1.234,56", "1234,5" or "R$ 10". Returns null when invalid. */
export function parseBRL(input: string): Decimal | null {
  const cleaned = input.replace(/R\$|\s/g, '')
  if (cleaned === '' || !/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleaned))
    return null
  return new Decimal(cleaned.replace(/\./g, '').replace(',', '.'))
}
