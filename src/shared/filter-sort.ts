import type { DayWindow, SortMode, Video, VideoMetrics } from './types'
import { SHORT_MAX_SECONDS, titleLooksLikeShort } from './parse-helpers'
import { t } from './i18n'

/**
 * Case/diacritic-insensitive fold for search. Turkish İ I ı i all become 'i';
 * ç ğ ş ö ü lose their marks via NFD.
 */
export function foldText(s: string): string {
  return s
    .replace(/[İIı]/g, 'i')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
}

const DAY_MS = 86_400_000

export function cutoffForDays(days: DayWindow | number, now = Date.now()): number {
  if (!days || days <= 0) return 0
  return now - days * DAY_MS
}

/** YouTube launched 2005-04-23. Anything earlier is a parse mistake, not a publish time. */
const YOUTUBE_EPOCH = Date.UTC(2005, 3, 23)

/**
 * Normalize a stored publish time.
 * Fixes unix-seconds only. Never substitutes fetchedAt — that made years-old
 * uploads look like they were published when we last synced.
 */
export function effectivePublishedAt(
  v: Pick<Video, 'publishedAt' | 'fetchedAt'>,
): number {
  let p = v.publishedAt
  if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0) return 0
  if (p < 1e12) p *= 1000
  if (p < YOUTUBE_EPOCH) return 0
  return p
}

/** Shorts flag, ≤3 min, #shorts title, or shorts thumbnail. */
export function isLikelyShort(
  v: Pick<Video, 'isShort' | 'durationSeconds' | 'title' | 'thumbnailUrl'>,
): boolean {
  if (v.isShort) return true
  const d = v.durationSeconds
  if (d != null && d > 0 && d <= SHORT_MAX_SECONDS) return true
  if (titleLooksLikeShort(v.title)) return true
  if (/\/oar\d*\.jpg|\boar2\b|\/frame0|\/shorts\//i.test(v.thumbnailUrl || '')) return true
  return false
}

/** Views per hour since publish — higher = rising faster. */
export function videoVelocity(v: Video, now = Date.now()): number {
  const published = effectivePublishedAt(v)
  const hours = Math.max((now - published) / 3_600_000, 0.5)
  return v.viewCount / hours
}

export function filterAndSortVideos<T extends Video & Partial<VideoMetrics>>(
  videos: T[],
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
    /** Hide known-duration videos shorter than this (seconds). 0 = off */
    minDurationSec?: number
    /** Hide known-duration videos longer than this (seconds). 0 = off */
    maxDurationSec?: number
  },
): T[] {
  const now = opts.now ?? Date.now()
  const cutoff = cutoffForDays(opts.days, now)
  const q = opts.search?.trim() ? foldText(opts.search.trim()) : ''
  const sort = opts.sort ?? 'velocity'
  const minViews = opts.minViews ?? 0
  const minVelocity = opts.minVelocity ?? 0
  const minDur = opts.minDurationSec ?? 0
  const maxDur = opts.maxDurationSec ?? 0

  const list = videos
    .filter((v) => {
      if (!opts.days) return true
      const p = effectivePublishedAt(v)
      if (!p) return false
      return p >= cutoff
    })
    .filter((v) => (opts.hideShorts ? !isLikelyShort(v) : true))
    // viewCount 0 = bilinmiyor (parse edilemedi) — min izlenme ile gizleme
    .filter((v) => minViews <= 0 || v.viewCount === 0 || v.viewCount >= minViews)
    .filter((v) => (minVelocity > 0 ? videoVelocity(v, now) >= minVelocity : true))
    // Süresi bilinmeyen (henüz hydrate edilmemiş) videolar gizlenmez
    .filter((v) => {
      const d = v.durationSeconds
      if (d == null || d <= 0) return true
      if (minDur > 0 && d < minDur) return false
      if (maxDur > 0 && d > maxDur) return false
      return true
    })
    .filter((v) => {
      if (!q) return true
      return (
        foldText(v.title).includes(q) ||
        foldText(v.channelName).includes(q)
      )
    })

  list.sort((a, b) => {
    const pa = effectivePublishedAt(a)
    const pb = effectivePublishedAt(b)
    if (sort === 'newest') {
      if (pb !== pa) return pb - pa
      return b.viewCount - a.viewCount
    }
    if (sort === 'views') {
      if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount
      return pb - pa
    }
    if (sort === 'outlier' || sort === 'subRatio' || sort === 'momentum') {
      const key =
        sort === 'outlier' ? 'outlierScore' : sort === 'subRatio' ? 'subRatio' : 'momentum'
      const ma = a[key]
      const mb = b[key]
      if (ma == null && mb != null) return 1
      if (ma != null && mb == null) return -1
      if (ma != null && mb != null && ma !== mb) return mb - ma
      if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount
      return pb - pa
    }
    const va = videoVelocity(a, now)
    const vb = videoVelocity(b, now)
    if (vb !== va) return vb - va
    if (b.viewCount !== a.viewCount) return b.viewCount - a.viewCount
    return pb - pa
  })

  return list
}

export function formatVelocity(v: number): string {
  const copy = t()
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}${copy.velocityMillions}${copy.velocityUnit}`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}${copy.velocityThousands}${copy.velocityUnit}`
  if (v >= 10) return `${Math.round(v)}${copy.velocityUnit}`
  return `${v.toFixed(1)}${copy.velocityUnit}`
}
