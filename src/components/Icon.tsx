interface IconProps {
  path: string
  size?: number
  strokeWidth?: number
}

/** Stroke icon from a raw SVG path string (24x24 grid). */
export function Icon({ path, size = 20, strokeWidth = 1.75 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}
