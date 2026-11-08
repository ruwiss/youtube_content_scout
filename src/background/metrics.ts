import type {
  Channel,
  ChannelRow,
  ChannelStats,
  Video,
  VideoFlags,
  VideoRow,
} from '../shared/types'
import { effectivePublishedAt, isLikelyShort } from '../shared/filter-sort'
import { dedupeChannelName } from '../shared/channel-display'

const MIN_OUTLIER_SAMPLES = 3
const MIN_MOMENTUM_GAP_MS = 15 * 60_000

/** Ids a channel's videos may be stored under (UC id and, while unresolved, @handle). */
export function channelStoreIds(c: Pick<Channel, 'channelId' | 'handle'>): string[] {
  return c.handle ? [c.channelId, c.handle] : [c.channelId]
}

export function median(values: number[]): number | undefined {
  if (!values.length) return undefined
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Views of a channel's stored non-Short videos with known views. */
function sampleViews(videos: Video[]): number[] {
  const out: number[] = []
  for (const v of videos) if (v.viewCount > 0 && !isLikelyShort(v)) out.push(v.viewCount)
  return out
}

function groupByChannel(videos: Video[]): Map<string, Video[]> {
  const by = new Map<string, Video[]>()
  for (const v of videos) {
    const list = by.get(v.channelId)
    if (list) list.push(v)
    else by.set(v.channelId, [v])
  }
  return by
}

export interface MetricsContext {
  medians: Map<string, number | undefined>
  subscribers: Map<string, number>
  flags: Record<string, VideoFlags>
  previousVisitAt?: number
}

/**
 * Build the lookup tables used to decorate videos. `stored` must be the full
 * store so medians are not skewed by the day window; `channels` are
 * subscriber sources (subscription and custom rows alike).
 */
export function buildMetricsContext(
  stored: Video[],
  channels: Array<Pick<Channel, 'channelId' | 'handle' | 'subscriberCount'>>,
  flags: Record<string, VideoFlags>,
  previousVisitAt?: number,
): MetricsContext {
  const medians = new Map<string, number | undefined>()
  for (const [id, list] of groupByChannel(stored)) {
    const views = sampleViews(list)
    medians.set(id, views.length >= MIN_OUTLIER_SAMPLES ? median(views) : undefined)
  }
  const subscribers = new Map<string, number>()
  for (const c of channels) {
    if (!c.subscriberCount || c.subscriberCount <= 0) continue
    for (const id of channelStoreIds(c)) subscribers.set(id, c.subscriberCount)
  }
  return { medians, subscribers, flags, previousVisitAt }
}

/** Attach VideoMetrics and normalize display fields. */
export function decorateVideos(videos: Video[], ctx: MetricsContext): VideoRow[] {
  return videos.map((v) => {
    const med = ctx.medians.get(v.channelId)
    const subs = ctx.subscribers.get(v.channelId)
    const row: VideoRow = {
      ...v,
      publishedAt: effectivePublishedAt(v),
      channelName: dedupeChannelName(v.channelName),
    }
    if (med && v.viewCount > 0) row.outlierScore = v.viewCount / med
    if (subs && v.viewCount > 0) row.subRatio = v.viewCount / subs
    const h = v.viewHistory
    if (h && h.length >= 2) {
      const [t1, n1] = h[h.length - 1]
      const [t0, n0] = h[h.length - 2]
      if (t1 - t0 >= MIN_MOMENTUM_GAP_MS) {
        row.momentum = Math.max(0, n1 - n0) / ((t1 - t0) / 3_600_000)
      }
    }
    row.isNew =
      ctx.previousVisitAt != null && v.firstSeenAt != null && v.firstSeenAt > ctx.previousVisitAt
    const f = ctx.flags[v.videoId]
    if (f) row.flags = f
    return row
  })
}

/** ChannelStats per channel from stored videos (shorts excluded from averages). */
export function buildChannelRows(channels: Channel[], videos: Video[]): ChannelRow[] {
  const by = groupByChannel(videos)
  return channels.map((c) => {
    const list: Video[] = []
    for (const id of channelStoreIds(c)) {
      const part = by.get(id)
      if (part) list.push(...part)
    }
    let lastUploadAt: number | undefined
    for (const v of list) {
      const p = effectivePublishedAt(v)
      if (p && p > (lastUploadAt ?? 0)) lastUploadAt = p
    }
    const views = sampleViews(list)
    const stats: ChannelStats = {
      lastUploadAt,
      avgViews: views.length ? views.reduce((a, b) => a + b, 0) / views.length : undefined,
      medianViews: median(views),
      storedVideoCount: list.length,
    }
    return { ...c, ...stats }
  })
}
