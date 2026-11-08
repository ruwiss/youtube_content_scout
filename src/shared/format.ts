import { localeTag, t } from './i18n'

export function formatCompact(n: number): string {
  return new Intl.NumberFormat(localeTag(), {
    notation: 'compact',
    compactDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(n)
}

export function formatViews(n: number): string {
  const copy = t()
  if (!Number.isFinite(n) || n < 0) return copy.viewsZero
  return copy.viewsCount(formatCompact(n))
}

export function formatRelativeTime(epochMs: number, now = Date.now()): string {
  const copy = t()
  const diff = Math.max(0, now - epochMs)
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return copy.justNow
  const min = Math.floor(sec / 60)
  if (min < 60) return copy.minutesAgo(min)
  const hr = Math.floor(min / 60)
  if (hr < 24) return copy.hoursAgo(hr)
  const day = Math.floor(hr / 24)
  if (day < 30) return copy.daysAgo(day)
  const mo = Math.floor(day / 30)
  if (mo < 12) return copy.monthsAgo(mo)
  return copy.yearsAgo(Math.floor(day / 365))
}

export function formatLastUpdate(epochMs?: number, now = Date.now()): string {
  if (!epochMs) return t().never
  return formatRelativeTime(epochMs, now)
}

/** Format seconds as YouTube-style duration: 1:02:03 or 12:34 */
export function formatDuration(seconds?: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return ''
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }
  return `${m}:${String(sec).padStart(2, '0')}`
}

export function minViewsLabel(n: number): string {
  const copy = t()
  if (n <= 0) return copy.all
  if (n >= 1_000_000) return `${n / 1_000_000}${copy.velocityMillions}+`
  if (n >= 1_000) return `${n / 1_000}${copy.velocityThousands}+`
  return `${n}+`
}

/** Preset label for the minimum views-per-hour filter. */
export function minVelocityLabel(n: number): string {
  const copy = t()
  if (n <= 0) return copy.all
  if (n >= 1_000) return `${n / 1_000}${copy.velocityThousands}${copy.velocityUnit}+`
  return `${n}${copy.velocityUnit}+`
}
