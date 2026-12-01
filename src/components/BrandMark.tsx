interface BrandMarkProps {
  size?: number
}

/** CostTrack mark. Uses currentColor so it follows the surrounding theme. */
export function BrandMark({ size = 26 }: BrandMarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path
        d="M37 13.84A16.5 16.5 0 1 0 37 34.16"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M15.5 31L21.5 24.5L26 28.5L33.5 21.5"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="33.5" cy="21.5" r="3" fill="currentColor" />
    </svg>
  )
}
