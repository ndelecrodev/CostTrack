import { useId, useRef, useState, type ReactNode } from 'react'
import { ImageUp, Trash2 } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { ImageError, prepareImage, type PreparedImage } from '@/lib/images'
import { Button } from './Button'
import s from './ui.module.css'

interface ImageFieldProps {
  title: string
  help: string
  /** What the picture looks like today (the Picture inside its coloured frame). */
  preview: ReactNode
  hasImage: boolean
  /** Frame colour behind the initials (the workspace colour); the default suits people. */
  frameColor?: string
  onUpload: (image: PreparedImage) => Promise<void>
  onRemove: () => Promise<void>
}

/** Choose, replace or remove a logo or photo. The file is checked and shrunk here, before upload. */
export function ImageField({
  title,
  help,
  preview,
  hasImage,
  frameColor,
  onUpload,
  onRemove,
}: ImageFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof ImageError ? err.message : friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={s.imageField}>
      <div
        className={s.imagePreview}
        style={frameColor ? { background: frameColor, color: '#fff' } : undefined}
        aria-hidden="true"
      >
        {preview}
      </div>
      <div className={s.imageBody}>
        <span className={s.label} id={`${id}-t`}>
          {title}
        </span>
        <span className={s.help}>{help}</span>
        <div className={s.imageActions}>
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-labelledby={`${id}-t`}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void run(async () => onUpload(await prepareImage(file)))
            }}
          />
          <Button
            type="button"
            variant="secondary"
            loading={busy}
            onClick={() => inputRef.current?.click()}
          >
            <ImageUp size={16} aria-hidden="true" />
            {hasImage ? 'Trocar imagem' : 'Escolher imagem'}
          </Button>
          {hasImage && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => void run(onRemove)}
            >
              <Trash2 size={16} aria-hidden="true" />
              Remover
            </Button>
          )}
        </div>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
