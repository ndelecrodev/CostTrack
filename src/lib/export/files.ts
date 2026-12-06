const pad = (n: number) => String(n).padStart(2, '0')

/** "Clínica Aurora" -> "clinica-aurora" (safe for file names on every system). */
export function slug(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s === '' ? 'espaco' : s.slice(0, 40)
}

export function dateStamp(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** lancamentos_<espaco>_AAAA-MM-DD_HHMM.csv */
export function csvFileName(workspace: string, now: Date = new Date()): string {
  return `lancamentos_${slug(workspace)}_${dateStamp(now)}_${pad(now.getHours())}${pad(now.getMinutes())}.csv`
}

/** relatorio-custos_<espaco>_AAAA-MM-DD.xlsx */
export function xlsxFileName(workspace: string, now: Date = new Date()): string {
  return `relatorio-custos_${slug(workspace)}_${dateStamp(now)}.xlsx`
}

/** relatorio-custos_<espaco>_AAAA-MM-DD.pdf */
export function pdfFileName(workspace: string, now: Date = new Date()): string {
  return `relatorio-custos_${slug(workspace)}_${dateStamp(now)}.pdf`
}

/** portfolio_AAAA-MM-DD.xlsx */
export function portfolioFileName(now: Date = new Date()): string {
  return `portfolio_${dateStamp(now)}.xlsx`
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** Starts a browser download for a Blob (the file never leaves the person's computer). */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
