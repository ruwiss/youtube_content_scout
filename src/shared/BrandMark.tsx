export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden
    >
      <rect x="6" y="18" width="5" height="8" rx="1" />
      <rect x="13.5" y="12" width="5" height="14" rx="1" />
      <rect x="21" y="6" width="5" height="20" rx="1" />
    </svg>
  )
}
