import { readEnv } from './env'

/** Where logos and photos live inside the public "avatars" bucket. */
export const AVATAR_BUCKET = 'avatars'

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
/** workspaces/<id>/<file> or users/<id>/<file>; nothing else is ever turned into an image address. */
export const IMAGE_PATH = new RegExp(`^(workspaces|users)/${UUID}/[A-Za-z0-9._-]{1,80}$`, 'i')

export function isImagePath(path: unknown): path is string {
  return typeof path === 'string' && IMAGE_PATH.test(path)
}

/** Public address of a stored image, or null when there is none or the path looks wrong. */
export function publicImageUrl(path: string | null | undefined): string | null {
  if (!isImagePath(path)) return null
  const url = readEnv()?.VITE_SUPABASE_URL
  if (!url) return null
  try {
    return `${new URL(url).origin}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`
  } catch {
    return null
  }
}

/** File names are random-looking and unique, so a new image never reuses a cached address. */
export function newImageFileName(prefix: 'logo' | 'avatar', ext: 'webp' | 'png'): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`
}

export const IMAGE_MAX_INPUT_BYTES = 8 * 1024 * 1024
export const IMAGE_OUTPUT_SIZE = 256
const MAX_PIXELS = 50_000_000

export type ImageKind = 'png' | 'jpeg' | 'webp'

/** Recognises the real file type from its first bytes (the name and the declared type can lie). */
export function detectImageType(bytes: Uint8Array): ImageKind | null {
  const is = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b)
  if (is(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (is(0, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (is(0, [0x52, 0x49, 0x46, 0x46]) && is(8, [0x57, 0x45, 0x42, 0x50])) return 'webp'
  return null
}

/** Largest centred square inside a w x h picture. */
export function squareCrop(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h)
  return { sx: Math.floor((w - side) / 2), sy: Math.floor((h - side) / 2), side }
}

export class ImageError extends Error {}

export interface PreparedImage {
  blob: Blob
  ext: 'webp' | 'png'
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Validates the chosen file and turns it into a small square picture. Redrawing it on a canvas
 * drops every extra byte (EXIF location, embedded data) and always yields a clean 256 px image.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (file.size === 0) throw new ImageError('O arquivo está vazio.')
  if (file.size > IMAGE_MAX_INPUT_BYTES) {
    throw new ImageError('A imagem tem mais de 8 MB. Escolha uma menor.')
  }
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (!detectImageType(head)) throw new ImageError('Use uma imagem PNG, JPG ou WebP.')

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImageError('Não foi possível ler essa imagem. Tente outro arquivo.')
  }
  try {
    if (bitmap.width < 32 || bitmap.height < 32) {
      throw new ImageError('A imagem é pequena demais. Use pelo menos 32 × 32 pixels.')
    }
    if (bitmap.width * bitmap.height > MAX_PIXELS) {
      throw new ImageError('A imagem é grande demais. Reduza as dimensões e tente de novo.')
    }
    const { sx, sy, side } = squareCrop(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = IMAGE_OUTPUT_SIZE
    canvas.height = IMAGE_OUTPUT_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageError('Este navegador não consegue preparar a imagem.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, IMAGE_OUTPUT_SIZE, IMAGE_OUTPUT_SIZE)

    const webp = await toBlob(canvas, 'image/webp', 0.9)
    if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' }
    const png = await toBlob(canvas, 'image/png')
    if (!png) throw new ImageError('Não foi possível preparar a imagem.')
    return { blob: png, ext: 'png' }
  } finally {
    bitmap.close()
  }
}
