const viewFormatter = new Intl.NumberFormat('tr-TR', {
  notation: 'compact',
  compactDisplay: 'short',
  maximumFractionDigits: 1,
})

export function formatViews(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0 görüntüleme'
  return `${viewFormatter.format(n)} görüntüleme`
}

export function formatRelativeTime(epochMs: number, now = Date.now()): string {
  const diff = Math.max(0, now - epochMs)
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return 'az önce'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} dk önce`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} sa önce`
  const day = Math.floor(hr / 24)
  if (day < 30) return `${day} gün önce`
  const mo = Math.floor(day / 30)
  if (mo < 12) return `${mo} ay önce`
  const yr = Math.floor(day / 365)
  return `${yr} yıl önce`
}

export function formatLastUpdate(epochMs?: number, now = Date.now()): string {
  if (!epochMs) return 'henüz yok'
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
