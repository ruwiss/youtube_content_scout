import type { Channel, CustomChannel, DayWindow, SortMode, VideoRow } from '../shared/types'
import { hydrateLocale, t } from '../shared/i18n'
import { dedupeChannelName } from '../shared/channel-display'
import { filterAndSortVideos } from '../shared/filter-sort'
import { jitter, sleep } from '../shared/parse-helpers'
import { channelsNeedingSubscribers } from './fetch-runner'
import { buildMetricsContext, decorateVideos } from './metrics'
import { resolveToUcid } from '../innertube/resolve-id'
import { fetchChannelStatsViaDataApi, fetchChannelViaDataApi } from '../youtube/data-api'
import {
  addCustomChannelRow,
  addQuotaUnits,
  getAllChannels,
  getCustomChannels,
  getSettings,
  getVideoFlags,
  loadStore,
  patchChannelSubscribers,
  readMetaSnapshot,
  patchCustomChannel,
  removeCustomChannelRow,
  replaceChannelVideos,
} from '../db/schema'

/* ── Input parsing ── */

export type ParsedChannelInput =
  | { kind: 'ucid'; channelId: string }
  | { kind: 'handle'; handle: string; url: string }
  | { kind: 'legacy'; key: string; url: string }

const UCID = /^UC[\w-]{20,}$/

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

function handleInput(raw: string): ParsedChannelInput {
  const handle = `@${safeDecode(raw.replace(/^@/, ''))}`
  return { kind: 'handle', handle, url: `https://www.youtube.com/${handle}` }
}

/**
 * Accepts a channel URL (any youtube.com path on the channel), a bare @handle,
 * or a UC… id. Returns null for anything that is not a channel reference.
 */
export function parseChannelInput(raw: string): ParsedChannelInput | null {
  const s = raw.trim()
  if (!s) return null
  if (UCID.test(s)) return { kind: 'ucid', channelId: s }

  const byId = s.match(/youtube\.com\/channel\/(UC[\w-]{20,})/i)
  if (byId) return { kind: 'ucid', channelId: byId[1] }

  if (/^@[^\s/?#]+$/.test(s)) return handleInput(s)

  const byHandle = s.match(/youtube\.com\/(@[^/?#\s]+)/i)
  if (byHandle) return handleInput(byHandle[1])

  const legacy = s.match(/youtube\.com\/(c|user)\/([^/?#\s]+)/i)
  if (legacy) {
    return {
      kind: 'legacy',
      key: safeDecode(legacy[2]),
      url: `https://www.youtube.com/${legacy[1].toLowerCase()}/${legacy[2]}`,
    }
  }
  return null
}

/* ── Add / remove ── */

/**
 * Resolve the input to a UC id (no API quota used — same page scrape the
 * subscription scan relies on) and store it. Videos are fetched later.
 */
export async function addCustomChannel(raw: string, folderId: string): Promise<CustomChannel> {
  await hydrateLocale()
  const parsed = parseChannelInput(raw)
  if (!parsed) throw new Error(t().customInvalidInput)

  let channelId: string | null
  let name: string
  let url: string
  let handle: string | undefined

  if (parsed.kind === 'ucid') {
    channelId = parsed.channelId
    name = parsed.channelId
    url = `https://www.youtube.com/channel/${parsed.channelId}`
  } else if (parsed.kind === 'handle') {
    handle = parsed.handle
    name = parsed.handle
    url = parsed.url
    channelId = await resolveToUcid(parsed.handle, parsed.url)
  } else {
    name = parsed.key
    url = parsed.url
    channelId = await resolveToUcid(`c:${parsed.key}`, parsed.url)
  }

  if (!channelId) throw new Error(t().customUnresolved)

  const entry: CustomChannel = {
    channelId,
    name,
    handle,
    url,
    addedAt: Date.now(),
    feedStatus: 'pending',
  }
  const row = await addCustomChannelRow(entry, folderId)
  if (!row) throw new Error(t().customDuplicate)
  return row
}

/**
 * Take the channel out of a folder. Its stored videos go once no folder lists
 * it any more — unless it is also a subscription.
 */
export async function removeCustomChannel(channelId: string, folderId: string): Promise<boolean> {
  const removed = await removeCustomChannelRow(channelId, folderId)
  if (removed !== 'dropped') return Boolean(removed)
  const subscribed = (await getAllChannels()).some((c) => c.channelId === channelId)
  if (!subscribed) await replaceChannelVideos(channelId, [])
  return true
}

/* ── Fetch ── */

export interface CustomFetchProgress {
  completed: number
  total: number
  errors: number
  currentChannel?: string
}

function asChannel(c: CustomChannel): Channel {
  return {
    channelId: c.channelId,
    name: c.name,
    url: c.url,
    handle: c.handle,
    extractedAt: 0,
    enabled: true,
    feedStatus: c.feedStatus,
  }
}

/**
 * Pull the last 14 days of uploads for one folder's channels, one channel at a
 * time. Videos land in the shared store, so a channel that is also subscribed
 * keeps one consistent set of rows.
 */
export async function runCustomFetch(
  folderId: string,
  onProgress: (p: CustomFetchProgress) => void,
): Promise<{ updated: number; errors: number; quotaRemaining?: number }> {
  await hydrateLocale()
  const apiKey = (await getSettings()).youtubeApiKey?.trim() || ''
  if (!apiKey) throw new Error(t().missingApiKey)

  const list = await getCustomChannels(folderId)
  if (!list.length) throw new Error(t().customEmptyList)

  try {
    const due = channelsNeedingSubscribers(list)
    if (due.length) {
      const stats = await fetchChannelStatsViaDataApi(
        due.map((c) => c.channelId),
        apiKey,
      )
      if (stats.units) await addQuotaUnits(stats.units)
      const now = Date.now()
      for (const s of stats.stats) {
        await patchCustomChannel(s.channelId, {
          subscriberCount: s.subscriberCount,
          subscribersFetchedAt: now,
        })
      }
      // Subscription rows share the same channel; keep them in step.
      await patchChannelSubscribers(stats.stats, now)
    }
  } catch {
    /* subscriber counts are optional */
  }

  const progress: CustomFetchProgress = { completed: 0, total: list.length, errors: 0 }
  let updated = 0
  let quotaRemaining: number | undefined
  onProgress({ ...progress })

  for (const channel of list) {
    onProgress({ ...progress, currentChannel: channel.name })
    const result = await fetchChannelViaDataApi(asChannel(channel), apiKey, Date.now())
    if (result.units) {
      quotaRemaining = (await addQuotaUnits(result.units)).remaining
    }

    if (result.fatal) {
      // Bad key or spent quota: every remaining channel would fail the same way.
      await patchCustomChannel(channel.channelId, { feedStatus: 'error', feedError: result.error })
      throw new Error(result.error ?? t().invalidApiKey)
    }

    if (result.error) {
      progress.errors++
      await patchCustomChannel(channel.channelId, {
        feedStatus: 'error',
        feedError: result.error,
      })
    } else {
      const title = result.channelTitle ? dedupeChannelName(result.channelTitle) : undefined
      const videos = title
        ? result.videos.map((v) => ({ ...v, channelName: title }))
        : result.videos
      await replaceChannelVideos(channel.channelId, videos)
      await patchCustomChannel(channel.channelId, {
        name: title || channel.name,
        fetchedAt: Date.now(),
        feedStatus: 'ok',
        feedError: videos.length ? undefined : t().noRecentVideos,
      })
      updated++
    }

    progress.completed++
    onProgress({ ...progress })
    await sleep(result.rateLimited ? jitter(800, 1500) : jitter(150, 350))
  }

  return { updated, errors: progress.errors, quotaRemaining }
}

/* ── Query ── */

/** Videos from one custom folder only, filtered and ranked for the Custom tab. */
export async function queryCustomVideos(opts: {
  folderId: string
  days: DayWindow
  hideShorts: boolean
  search?: string
  sort?: SortMode
  minViews?: number
  minVelocity?: number
  minDurationSec?: number
  maxDurationSec?: number
}) {
  const [custom, store, flags, meta] = await Promise.all([
    getCustomChannels(opts.folderId),
    loadStore(),
    getVideoFlags(),
    readMetaSnapshot(),
  ])
  const ids = new Set(custom.map((c) => c.channelId))
  const all = store.videos.filter((v) => ids.has(v.channelId))
  const previousVisitAt =
    typeof meta['previousVisitAt'] === 'number' ? (meta['previousVisitAt'] as number) : undefined
  // Subscriber counts come from the custom rows, falling back to subscription rows.
  const subs = [...store.channels.filter((c) => !ids.has(c.channelId)), ...custom]
  const ctx = buildMetricsContext(store.videos, subs, flags, previousVisitAt)
  const decorated: VideoRow[] = decorateVideos(all, ctx)
  const videos = filterAndSortVideos(decorated, {
    days: opts.days,
    hideShorts: opts.hideShorts,
    search: opts.search,
    sort: opts.sort ?? 'views',
    minViews: opts.minViews ?? 0,
    minVelocity: opts.minVelocity ?? 0,
    minDurationSec: opts.minDurationSec ?? 0,
    maxDurationSec: opts.maxDurationSec ?? 0,
  })
  return { videos, channelCount: custom.length, storedCount: all.length }
}
