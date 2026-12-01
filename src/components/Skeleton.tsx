import s from './ui.module.css'

interface SkeletonProps {
  width?: number | string
  height?: number | string
  /** Reserve space by proportion (e.g. "2 / 1") so content does not push the page when it arrives. */
  ratio?: string
}

export function Skeleton({ width = '100%', height = 16, ratio }: SkeletonProps) {
  return (
    <span
      className={s.skeleton}
      style={ratio ? { width, aspectRatio: ratio } : { width, height }}
      aria-hidden="true"
    />
  )
}
