import type { SavedThumb, ThumbSort } from './types'

const VIDEO_ID = /^[\w-]{11}$/
const DAY_MS = 86_400_000

/** Views are still climbing steeply before this age, so the score is provisional. */
export const THUMB_SETTLE_DAYS = 7
/** Stats older than this are re-read when the Thumbnails tab opens. */
export const THUMB_STATS_TTL_MS = DAY_MS
const MIN_BASELINE_SAMPLES = 3

export interface VideoRef {
  videoId: string
  isShort: boolean
}

/** Video id from any YouTube video link (watch, shorts, live, embed, youtu.be) or a bare id. */
export function parseVideoInput(raw: string): VideoRef | null {
  const s = raw.trim()
  if (VIDEO_ID.test(s)) return { videoId: s, isShort: false }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '')
  let id: string | null | undefined
  let isShort = false
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1]
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, kind, rest] = url.pathname.split('/')
    if (kind === 'watch') id = url.searchParams.get('v')
    else if (kind === 'shorts' || kind === 'live' || kind === 'embed') {
      id = rest
      isShort = kind === 'shorts'
    }
  }
  return id && VIDEO_ID.test(id) ? { videoId: id, isShort } : null
}

export function videoUrl(v: { videoId: string; isShort?: boolean }): string {
  return v.isShort
    ? `https://www.youtube.com/shorts/${v.videoId}`
    : `https://www.youtube.com/watch?v=${v.videoId}`
}

/**
 * Image URLs to try, largest first. `seenUrl` is the image the user actually
 * looked at: when YouTube is A/B testing covers it is a `_custom_` variant that
 * the standard names do not return, so it goes first.
 */
export function thumbImageUrls(v: VideoRef, seenUrl?: string): string[] {
  const base = `https://i.ytimg.com/vi/${v.videoId}`
  const urls = ['maxresdefault', 'hq720', 'sddefault', 'hqdefault'].map((n) => `${base}/${n}.jpg`)
  if (v.isShort) urls.unshift(`${base}/oar2.jpg`)
  if (
    seenUrl &&
    /^https:\/\/i\d*\.ytimg\.com\//i.test(seenUrl) &&
    seenUrl.includes(`/${v.videoId}/`) &&
    /_custom_\d/.test(seenUrl)
  ) {
    urls.unshift(seenUrl)
  }
  return urls
}

export interface BaselineSample {
  videoId: string
  publishedAt: number
  views: number
  isShort: boolean
}

/**
 * The channel's typical views: median of its recent uploads of the same format
 * (Shorts and long videos live on different scales). Uploads younger than a
 * week are skipped while enough settled ones remain.
 */
export function channelBaseline(
  samples: BaselineSample[],
  video: { videoId: string; isShort: boolean },
  now = Date.now(),
): number | undefined {
  const same = samples.filter(
    (s) => s.videoId !== video.videoId && s.isShort === video.isShort && s.views > 0,
  )
  const settled = same.filter((s) => now - s.publishedAt >= THUMB_SETTLE_DAYS * DAY_MS)
  const views = (settled.length >= MIN_BASELINE_SAMPLES ? settled : same)
    .map((s) => s.views)
    .sort((a, b) => a - b)
  if (views.length < MIN_BASELINE_SAMPLES) return undefined
  const mid = views.length >> 1
  return views.length % 2 ? views[mid] : (views[mid - 1] + views[mid]) / 2
}

/** Current views ÷ the channel's typical views at the time of saving. 1 = an average video. */
export function thumbScore(v: SavedThumb): number | undefined {
  return v.views != null && v.baselineViews ? v.views / v.baselineViews : undefined
}

/** The stats were read before the video was a week old: the score will still move. */
export function isEarlyScore(v: SavedThumb): boolean {
  return Boolean(
    v.publishedAt && v.statsAt && v.statsAt - v.publishedAt < THUMB_SETTLE_DAYS * DAY_MS,
  )
}

/** Views gained since the first reading. Undefined until a day has passed. */
export function viewsGained(v: SavedThumb): number | undefined {
  if (v.views == null || v.firstViews == null || !v.statsAt || !v.firstStatsAt) return undefined
  if (v.statsAt - v.firstStatsAt < DAY_MS) return undefined
  return Math.max(0, v.views - v.firstViews)
}

export function subscriberRatio(v: SavedThumb): number | undefined {
  return v.views != null && v.subscribers ? v.views / v.subscribers : undefined
}

export function needsStats(v: SavedThumb, now = Date.now()): boolean {
  return !v.statsAt || now - v.statsAt > THUMB_STATS_TTL_MS
}

/** Entries without the metric go last; ties fall back to the newest save. */
export function sortThumbs(list: SavedThumb[], sort: ThumbSort): SavedThumb[] {
  const metric = (v: SavedThumb): number | undefined =>
    sort === 'score'
      ? thumbScore(v)
      : sort === 'views'
        ? v.views
        : sort === 'subRatio'
          ? subscriberRatio(v)
          : v.savedAt
  return [...list].sort(
    (a, b) => (metric(b) ?? -1) - (metric(a) ?? -1) || b.savedAt - a.savedAt,
  )
}
