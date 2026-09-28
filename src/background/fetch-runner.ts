import {
  BACKOFF_JITTER_MS,
  CHECKPOINT_EVERY,
  MAX_CONCURRENCY,
  MIN_CONCURRENCY,
  REQUEST_JITTER_MS,
} from '../shared/constants'
import { hydrateLocale, t } from '../shared/i18n'
import type { Channel, DayWindow, FetchMode, FetchProgress, Video } from '../shared/types'
import {
  getEnabledChannels,
  getSettings,
  getVideosForEnabledChannels,
  setMeta,
  updateChannelFeed,
  remappingChannelVideos,
  replaceChannelVideos,
  patchVideoDurations,
  upsertChannels,
  applyRssVideos,
  patchChannel,
  removeChannel,
} from '../db/schema'
import {
  channelsNeedingRefresh,
  fetchChannelVideosInWindow,
  fetchVideoDurationSeconds,
} from '../innertube/client'
import { fetchChannelRss } from '../innertube/rss'
import { resolveToUcid } from '../innertube/resolve-id'
import { dedupeChannelName } from '../shared/channel-display'
import { jitter, sleep } from '../shared/parse-helpers'

export type ProgressCb = (p: FetchProgress) => void

let cancelRequested = false
let activeConcurrency = 14

export function requestFetchCancel(): void {
  cancelRequested = true
}

async function ensureUcid(channel: Channel): Promise<Channel> {
  if (channel.channelId.startsWith('UC')) return channel

  const handle =
    channel.handle ||
    (channel.channelId.startsWith('@') ? channel.channelId : undefined) ||
    channel.url?.match(/youtube\.com\/(@[^/?#]+)/i)?.[1]

  const ucid = await resolveToUcid(channel.channelId, channel.url || (handle ? `https://www.youtube.com/${handle}` : undefined))

  if (!ucid) {
    // Keep @handle — video fetch can use handle URL; do not hard-fail the channel
    if (handle || channel.channelId.startsWith('@')) {
      return {
        ...channel,
        handle: handle || channel.channelId,
        url: channel.url || `https://www.youtube.com/${handle || channel.channelId}`,
      }
    }
    throw new Error(t().channelIdUnresolved)
  }

  const updated: Channel = {
    ...channel,
    channelId: ucid,
    url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${ucid}`,
    handle: handle || channel.handle,
  }
  await upsertChannels([updated])
  if (channel.channelId !== ucid) {
    await remappingChannelVideos(channel.channelId, ucid)
    await removeChannel(channel.channelId)
  }
  return updated
}

async function applyMeta(channel: Channel, meta?: { title?: string; avatarUrl?: string; handle?: string }) {
  if (!meta) return
  const patch: Partial<Channel> = {}
  if (meta.avatarUrl && !channel.avatarUrl) patch.avatarUrl = meta.avatarUrl
  if (meta.avatarUrl && channel.avatarUrl?.startsWith('data:')) patch.avatarUrl = meta.avatarUrl
  if (meta.title && (channel.name === channel.channelId || channel.name.length < 2)) {
    patch.name = dedupeChannelName(meta.title)
  }
  if (meta.handle && !channel.handle) patch.handle = meta.handle
  if (Object.keys(patch).length) {
    await patchChannel(channel.channelId, patch)
  }
}

function pickQueue(
  enabled: Channel[],
  mode: FetchMode,
  feedTtlMs: number,
): Channel[] {
  if (mode === 'errors-only') {
    return enabled.filter((c) => c.feedStatus === 'error' || c.feedStatus === 'pending')
  }
  if (mode === 'cache-only') return []
  return channelsNeedingRefresh(enabled, mode, feedTtlMs)
}

async function processChannel(
  channel: Channel,
  days: DayWindow,
  deep: boolean,
): Promise<{ error?: string; rateLimited?: boolean }> {
  try {
    const resolved = await ensureUcid(channel)
    const result = await fetchChannelVideosInWindow(resolved, days, Date.now(), { deep })
    if (result.videos.length) {
      await replaceChannelVideos(resolved.channelId, result.videos)
    }
    await applyMeta(resolved, result.meta)

    const rateLimited = Boolean(result.error?.startsWith('RATE_LIMIT'))

    if (rateLimited) {
      await updateChannelFeed(resolved.channelId, {
        feedStatus: 'error',
        feedError: result.error,
      })
      return { error: result.error, rateLimited: true }
    }

    // Soft success: reachable (with or without recent videos)
    if (!result.error) {
      await updateChannelFeed(resolved.channelId, {
        feedFetchedAt: Date.now(),
        feedStatus: 'ok',
        feedError: result.videos.length ? undefined : t().noRecentVideos,
      })
      return {}
    }

    await updateChannelFeed(resolved.channelId, {
      feedFetchedAt: Date.now(),
      feedStatus: 'error',
      feedError: result.error,
    })
    return { error: result.error, rateLimited: false }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const rateLimited = msg.startsWith('RATE_LIMIT') || /429|503/.test(msg)
    const friendly =
      msg.includes('abort') || msg.includes('AbortError') ? t().timeout : msg
    try {
      await updateChannelFeed(channel.channelId, {
        feedStatus: 'error',
        feedError: friendly,
      })
    } catch {
      /* ignore */
    }
    return { error: friendly, rateLimited }
  }
}

export async function runVideoFetch(
  mode: FetchMode,
  days: DayWindow,
  onProgress: ProgressCb,
): Promise<{ videos: Video[]; progress: FetchProgress; fromCache: boolean }> {
  cancelRequested = false
  await hydrateLocale()
  const settings = await getSettings()
  const enabled = await getEnabledChannels()

  if (!enabled.length) {
    throw new Error(t().noEnabledChannels)
  }

  const queue = pickQueue(enabled, mode, settings.feedTtlMs)

  if (!queue.length) {
    const videos = await getVideosForEnabledChannels()
    const progress: FetchProgress = {
      completed: enabled.length,
      total: enabled.length,
      errors: 0,
      mode: 'cache-only',
      concurrency: 0,
    }
    return { videos, progress, fromCache: true }
  }

  activeConcurrency = Math.max(
    MIN_CONCURRENCY,
    Math.min(settings.concurrency, MAX_CONCURRENCY),
  )

  // Error retries: fewer workers, deep strategy
  const deep = mode === 'errors-only'
  if (deep) {
    activeConcurrency = Math.min(4, activeConcurrency)
  }

  const progress: FetchProgress = {
    completed: 0,
    total: queue.length,
    errors: 0,
    mode,
    concurrency: activeConcurrency,
  }
  onProgress({ ...progress })

  await runPool(queue, days, progress, onProgress, deep)

  // Auto deep-retry remaining errors (once) after normal modes
  if (!cancelRequested && mode !== 'errors-only') {
    const still = (await getEnabledChannels()).filter((c) => c.feedStatus === 'error')
    const qids = new Set(queue.map((c) => c.channelId))
    const retry = still.filter((c) => qids.has(c.channelId) || still.length <= 40)
    if (retry.length) {
      progress.mode = 'errors-only'
      progress.total = progress.completed + retry.length
      progress.currentChannel = t().deepRetry(retry.length)
      onProgress({ ...progress })
      activeConcurrency = 3
      await runPool(retry, days, progress, onProgress, true)
    }
  } else if (!cancelRequested && mode === 'errors-only') {
    // Second sequential pass for stubborn failures
    const still = (await getEnabledChannels()).filter((c) => c.feedStatus === 'error')
    if (still.length) {
      progress.total = progress.completed + still.length
      progress.currentChannel = t().sequentialRetry(still.length)
      onProgress({ ...progress })
      activeConcurrency = 1
      await runPool(still, days, progress, onProgress, true)
    }
  }

  await setMeta(
    mode === 'force' || mode === 'bootstrap' ? 'lastFullFeedSyncAt' : 'lastPartialFeedSyncAt',
    Date.now(),
  )

  const videos = await getVideosForEnabledChannels()
  const errCount = (await getEnabledChannels()).filter((c) => c.feedStatus === 'error').length
  progress.errors = errCount
  return { videos, progress, fromCache: false }
}

async function runPool(
  queue: Channel[],
  days: DayWindow,
  progress: FetchProgress,
  onProgress: ProgressCb,
  deep: boolean,
): Promise<void> {
  let cursor = 0
  let rateLimitHits = 0

  async function worker(): Promise<void> {
    while (true) {
      if (cancelRequested) return
      const i = cursor++
      if (i >= queue.length) return

      const channel = queue[i]
      progress.currentChannel = channel.name
      progress.concurrency = activeConcurrency
      onProgress({ ...progress })

      // Deep retries: small pause between channels to avoid burst 429
      if (deep) await sleep(jitter(200, 500))

      const result = await processChannel(channel, days, deep)

      if (result.rateLimited) {
        rateLimitHits++
        activeConcurrency = Math.max(MIN_CONCURRENCY, activeConcurrency - 2)
        progress.concurrency = activeConcurrency
        await sleep(jitter(BACKOFF_JITTER_MS[0], BACKOFF_JITTER_MS[1]) * Math.min(rateLimitHits, 5))
      } else if (result.error) {
        progress.errors++
        await sleep(jitter(REQUEST_JITTER_MS[0], REQUEST_JITTER_MS[1]))
      } else {
        if (rateLimitHits > 0) rateLimitHits = Math.max(0, rateLimitHits - 1)
        if (activeConcurrency < MAX_CONCURRENCY && rateLimitHits === 0 && i % 20 === 0 && !deep) {
          activeConcurrency = Math.min(MAX_CONCURRENCY, activeConcurrency + 1)
        }
        await sleep(jitter(REQUEST_JITTER_MS[0], REQUEST_JITTER_MS[1]))
      }

      progress.completed++
      onProgress({ ...progress })

      if (progress.completed % CHECKPOINT_EVERY === 0) {
        await setMeta('lastPartialFeedSyncAt', Date.now())
      }
    }
  }

  const workers = Math.max(1, Math.min(activeConcurrency, queue.length))
  await Promise.all(Array.from({ length: workers }, () => worker()))
}

export function decideFetchMode(
  enabledCount: number,
  videoCount: number,
  staleCount: number,
  opts?: { force?: boolean; retryErrors?: boolean },
): FetchMode {
  if (opts?.retryErrors) return 'errors-only'
  if (opts?.force) return 'force'
  if (!enabledCount) return 'cache-only'
  if (!videoCount) return 'bootstrap'
  if (staleCount === 0) return 'cache-only'
  return 'stale-only'
}

/** Overlay Atom feed publish times and insert uploads missing from IndexedDB. */
export async function repairPublishedAtFromRss(): Promise<number> {
  const enabled = await getEnabledChannels()
  const queue = enabled.filter((c) => c.channelId.startsWith('UC') || c.handle || c.channelId.startsWith('@'))
  if (!queue.length) return 0

  const now = Date.now()
  const videos: Video[] = []
  let cursor = 0
  const workers = Math.min(8, queue.length)

  async function worker(): Promise<void> {
    while (cursor < queue.length) {
      const channel = queue[cursor++]
      let storeId = channel.channelId
      let ucid = channel.channelId.startsWith('UC') ? channel.channelId : ''
      if (!ucid) {
        const resolved = await ensureUcid(channel)
        if (!resolved.channelId.startsWith('UC')) continue
        ucid = resolved.channelId
        storeId = resolved.channelId
      }
      const rss = await fetchChannelRss(ucid)
      for (const r of rss) {
        videos.push({
          videoId: r.videoId,
          channelId: storeId,
          channelName: dedupeChannelName(channel.name || channel.channelId),
          title: r.title,
          publishedAt: r.publishedAt,
          viewCount: r.viewCount,
          thumbnailUrl: r.thumbnailUrl,
          isShort: r.isShort,
          fetchedAt: now,
        })
      }
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()))
  return applyRssVideos(videos)
}

/** Fill lengthSeconds via player API for rows that have no duration. */
export async function hydrateVideoDurations(videoIds: string[]): Promise<number> {
  const unique = [...new Set(videoIds.filter(Boolean))].slice(0, 80)
  if (!unique.length) return 0
  const updates: Array<{ videoId: string; durationSeconds: number }> = []
  let cursor = 0
  const workers = Math.min(4, unique.length)

  async function worker(): Promise<void> {
    while (cursor < unique.length) {
      const id = unique[cursor++]
      const d = await fetchVideoDurationSeconds(id)
      if (d != null) updates.push({ videoId: id, durationSeconds: d })
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()))
  return patchVideoDurations(updates)
}
