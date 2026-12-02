import { useState } from 'react'
import { publicImageUrl } from '@/lib/images'
import s from './ui.module.css'

interface PictureProps {
  /** Stored path of a logo or photo; anything that is not one of ours is ignored. */
  path: string | null | undefined
  /** Shown while there is no image, or when it fails to load. */
  initials: string
}

/**
 * Fills its round or square parent with the picture, or with the initials when there is none.
 * The parent already carries the size, colour and radius; this only decides what goes inside.
 */
export function Picture({ path, initials }: PictureProps) {
  const url = publicImageUrl(path)
  const [failed, setFailed] = useState<string | null>(null)
  if (!url || failed === url) return <>{initials}</>
  return (
    <img
      src={url}
      alt=""
      className={s.picture}
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(url)}
    />
  )
}
