/** A CSV cell: text is guarded against formula injection, numbers are written with a decimal comma. */
export type CsvCell = string | number | null | undefined

const BOM = '﻿'
const SEPARATOR = ';'
const EOL = '\r\n'

/** Characters that make Excel/LibreOffice read a cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/

/** Prefixes a quote so the cell stays plain text in a spreadsheet. */
export function guardFormula(text: string): string {
  return FORMULA_START.test(text) ? `'${text}` : text
}

/** pt-BR number: 1234.5 -> "1234,5" (no thousands separator, so the cell stays numeric in Excel). */
export function formatCsvNumber(n: number): string {
  return String(n).replace('.', ',')
}

/** Escapes one cell: formula guard first, then quotes doubled and the cell wrapped when needed. */
export function escapeCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return ''
  const text = typeof cell === 'number' ? formatCsvNumber(cell) : guardFormula(cell)
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/**
 * CSV for Excel in Brazil: `;` separator, UTF-8 with BOM (accents open correctly) and CRLF line breaks.
 */
export function toCsv(rows: CsvCell[][]): string {
  return BOM + rows.map((r) => r.map(escapeCell).join(SEPARATOR)).join(EOL) + EOL
}

export function csvBlob(rows: CsvCell[][]): Blob {
  return new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' })
}
