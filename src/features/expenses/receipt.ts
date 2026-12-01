export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPT_ACCEPT = 'application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png'

const EXT_TYPE: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ''
}

/** Content type used for the upload (falls back to the extension when the browser gives none). */
export function receiptContentType(file: { name: string; type: string }): string | null {
  const byType = Object.values(EXT_TYPE).find((t) => t === file.type)
  return byType ?? EXT_TYPE[extensionOf(file.name)] ?? null
}

/** Returns an error message in Portuguese, or null when the file can be sent. */
export function validateReceipt(file: { name: string; type: string; size: number }): string | null {
  if (receiptContentType(file) === null) return 'Envie um arquivo PDF, JPG ou PNG.'
  if (file.size === 0) return 'O arquivo está vazio.'
  if (file.size > RECEIPT_MAX_BYTES) return 'O arquivo tem mais de 5 MB. Envie um menor.'
  return null
}

/**
 * Storage paths only allow [A-Za-z0-9._-] (1 to 120 chars). Accents are stripped, everything else
 * becomes "-", and a leading dot is avoided so the file is never hidden or a path traversal.
 */
export function sanitizeFileName(name: string): string {
  const ext = extensionOf(name)
  const base = ext ? name.slice(0, name.length - ext.length - 1) : name
  const clean = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/\.{2,}/g, '.')
      .replace(/^[.-]+|[.-]+$/g, '')
  const cleanExt = clean(ext).slice(0, 10)
  const room = 120 - (cleanExt ? cleanExt.length + 1 : 0)
  const cleanBase = clean(base).slice(0, Math.max(room, 1)) || 'comprovante'
  return cleanExt ? `${cleanBase}.${cleanExt}` : cleanBase
}

export function isImagePath(path: string): boolean {
  return /\.(jpe?g|png)$/i.test(path)
}

export function fileNameFromPath(path: string): string {
  return path.split('/').pop() ?? path
}
