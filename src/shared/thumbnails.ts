/**
 * Stable YouTube thumbnail URLs.
 * Scraped googleusercontent / maxres URLs often 404 or go black after a day.
 * i.ytimg.com/vi/{id}/hqdefault.jpg is the most reliable public fallback.
 */

const YTIMG_HOST = /^https?:\/\/i\d*\.ytimg\.com\//i

export function stableThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`
}

/**
 * Ordered candidates for <img onError> fallback chain.
 * Prefer durable ytimg variants over ephemeral CDN URLs from Innertube.
 */
export function thumbnailCandidates(videoId: string, preferred?: string | null): string[] {
  const id = videoId.trim()
  if (!id) return []

  const chain = [
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    `https://i.ytimg.com/vi/${id}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    `https://i.ytimg.com/vi/${id}/hq720.jpg`,
    `https://i.ytimg.com/vi/${id}/0.jpg`,
    `https://i.ytimg.com/vi_webp/${id}/hqdefault.webp`,
  ]

  const out: string[] = []
  const seen = new Set<string>()

  const push = (u: string | undefined | null) => {
    if (!u) return
    let url = u.trim()
    if (url.startsWith('//')) url = `https:${url}`
    if (!url.startsWith('http')) return
    // Skip maxres — frequently 404 for non-HD uploads (shows as broken)
    if (/maxresdefault/i.test(url)) return
    if (seen.has(url)) return
    seen.add(url)
    out.push(url)
  }

  // Only keep preferred if it's already a stable ytimg URL
  if (preferred && YTIMG_HOST.test(preferred.replace(/^\/\//, 'https://'))) {
    push(preferred)
  }

  for (const u of chain) push(u)
  return out
}

/** Normalize stored URL at fetch time — always land on a durable default. */
export function normalizeThumbnailUrl(videoId: string, scraped?: string | null): string {
  const candidates = thumbnailCandidates(videoId, scraped)
  return candidates[0] || stableThumbnailUrl(videoId)
}
