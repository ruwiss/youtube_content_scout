import type { DayWindow, Video } from './types'

export type SortMode = 'velocity' | 'views' | 'newest'

export function cutoffForDays(days: DayWindow, now = Date.now()): number {
  return now - days * 24 * 60 * 60 * 1000
}

/** Views per hour since publish — higher = rising faster. */
export function videoVelocity(v: Video, now = Date.now()): number {
  const hours = Math.max((now - v.publishedAt) / 3_600_000, 0.5)
  return v.viewCount / hours
}

export function filterAndSortVideos(
  videos: Video[],
  opts: {
    days: DayWindow
    hideShorts: boolean
    search?: string
    now?: number
    sort?: SortMode
    /** Minimum absolute views */
    minViews?: number
    /** Minimum views/hour (velocity) */
    minVelocity?: number
  },
): Video[] {
  const now = opts.now ?? Date.now()
  const cutoff = cutoffForDays(opts.days, now)
  const q = opts.search?.trim().toLowerCase()
  const sort = opts.sort ?? 'velocity'
  const minViews = opts.minViews ?? 0
  const minVelocity = opts.minVelocity ?? 0

  const list = videos
    .filter((v) => v.publishedAt >= cutoff)
    .filter((v) => (opts.hideShorts ? !v.isShort : true))
    .filter((v) => v.viewCount >= minViews)
    .filter((v) => (minVelocity > 0 ? videoVelocity(v, now) >= minVelocity : true))
    .filter((v) => {
      if (!q) return true
      return (
        v.title.toLowerCase().includes(q) ||
        v.channelName.toLowerCase().includes(q)
      )
    })

  list.sort((a, b) => {
    if (sort === 'newest') {
      if (b.publishedAt !== a.publishedAt) return b.publishedAt - a.publishedAt
      return b.viewCount - a.viewCount
    }
    if (sort === 'views') {
      if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount
      return b.publishedAt - a.publishedAt
    }
    // velocity (default): rising content
    const va = videoVelocity(a, now)
    const vb = videoVelocity(b, now)
    if (vb !== va) return vb - va
    if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount
    return b.publishedAt - a.publishedAt
  })

  return list
}

export function formatVelocity(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}Mn/sa`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}B/sa`
  if (v >= 10) return `${Math.round(v)}/sa`
  return `${v.toFixed(1)}/sa`
}
