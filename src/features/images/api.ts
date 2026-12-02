import { AVATAR_BUCKET, isImagePath, newImageFileName, type PreparedImage } from '@/lib/images'
import { requireSupabase } from '@/lib/supabase'

const CACHE_SECONDS = '31536000'

async function uploadFile(path: string, image: PreparedImage): Promise<void> {
  const { error } = await requireSupabase()
    .storage.from(AVATAR_BUCKET)
    .upload(path, image.blob, {
      contentType: image.ext === 'webp' ? 'image/webp' : 'image/png',
      cacheControl: CACHE_SECONDS,
      upsert: false,
    })
  if (error) throw error
}

/** Best effort: a leftover file is harmless, so a failed clean-up never blocks the person. */
async function removeFile(path: string | null | undefined): Promise<void> {
  if (!isImagePath(path)) return
  try {
    await requireSupabase().storage.from(AVATAR_BUCKET).remove([path])
  } catch {
    /* ignore */
  }
}

/** Sends a new logo, points the workspace at it, then deletes the previous file. */
export async function setWorkspaceLogo(
  ws: string,
  image: PreparedImage,
  previous: string | null | undefined,
): Promise<void> {
  const path = `workspaces/${ws}/${newImageFileName('logo', image.ext)}`
  await uploadFile(path, image)
  const { error } = await requireSupabase().rpc('set_workspace_logo', { p_id: ws, p_path: path })
  if (error) {
    await removeFile(path)
    throw error
  }
  await removeFile(previous)
}

export async function clearWorkspaceLogo(ws: string, previous: string | null | undefined) {
  const { error } = await requireSupabase().rpc('set_workspace_logo', { p_id: ws, p_path: null })
  if (error) throw error
  await removeFile(previous)
}

async function pointProfileAt(userId: string, path: string | null): Promise<void> {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({ avatar_path: path })
    .eq('id', userId)
  if (error) throw error
}

export async function setAvatar(
  userId: string,
  image: PreparedImage,
  previous: string | null | undefined,
): Promise<void> {
  const path = `users/${userId}/${newImageFileName('avatar', image.ext)}`
  await uploadFile(path, image)
  try {
    await pointProfileAt(userId, path)
  } catch (err) {
    await removeFile(path)
    throw err
  }
  await removeFile(previous)
}

export async function clearAvatar(userId: string, previous: string | null | undefined) {
  await pointProfileAt(userId, null)
  await removeFile(previous)
}
