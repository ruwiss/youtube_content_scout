import { FETCH_WINDOW_DAYS } from '../shared/constants'
import type { Channel, Video } from '../shared/types'
import { dedupeChannelName } from '../shared/channel-display'
import { cutoffForDays } from '../shared/filter-sort'
import { t } from '../shared/i18n'
import { SHORT_MAX_SECONDS, titleLooksLikeShort } from '../shared/parse-helpers'
import { normalizeThumbnailUrl } from '../shared/thumbnails'

const API = 'https://www.googleapis.com/youtube/v3'
const MAX_PAGES = 5

export function uploadsPlaylistId(channelId: string): string | null {
  if (!channelId.startsWith('UC') || channelId.length < 10) return null
  return `UU${channelId.slice(2)}`
}

/** ISO-8601 duration from videos.list, e.g. PT1H2M3S. */
export function parseIsoDuration(iso: string | null | undefined): number | null {
  if (!iso) return null
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso)
  if (!m || (!m[1] && !m[2] && !m[3])) return null
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
}

export type ApiFatal = 'quota' | 'key'

export interface DataApiChannelResult {
  videos: Video[]
  pages: number
  units: number
  error?: string
  fatal?: ApiFatal
  rateLimited?: boolean
}

type Spend = (units: number) => void

function scrub(msg: string): string {
  return msg.replace(/key=[^&\s]+/gi, 'key=…')
}

function reasonOf(json: unknown): string {
  const err = (json as { error?: { errors?: Array<{ reason?: string }>; message?: string } })?.error
  return err?.errors?.[0]?.reason || ''
}

async function apiGet(
  path: string,
  params: Record<string, string>,
  apiKey: string,
  spend: Spend,
): Promise<{ status: number; json: unknown; reason: string }> {
  const url = new URL(`${API}/${path}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  url.searchParams.set('key', apiKey)
  const res = await fetch(url.toString(), { method: 'GET', credentials: 'omit' })
  spend(1)
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json, reason: reasonOf(json) }
}

function fatalOf(reason: string): ApiFatal | undefined {
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return 'quota'
  if (reason === 'keyInvalid') return 'key'
  return undefined
}

function isRateLimit(status: number, reason: string): boolean {
  return status === 429 || reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded'
}

interface PlaylistItem {
  videoId: string
  title: string
  publishedAt: number
  thumbnailUrl: string
}

async function listRecentUploads(
  playlistId: string,
  apiKey: string,
  cutoff: number,
  spend: Spend,
): Promise<{ items: PlaylistItem[]; pages: number; fatal?: ApiFatal; rateLimited?: boolean; error?: string }> {
  const items: PlaylistItem[] = []
  let pageToken = ''
  let pages = 0
  while (pages < MAX_PAGES) {
    const { status, json, reason } = await apiGet(
      'playlistItems',
      {
        part: 'snippet',
        playlistId,
        maxResults: '50',
        ...(pageToken ? { pageToken } : {}),
      },
      apiKey,
      spend,
    )
    pages++
    const fatal = fatalOf(reason)
    if (fatal) return { items, pages, fatal, error: fatal === 'quota' ? t().quotaExceeded : t().invalidApiKey }
    if (isRateLimit(status, reason)) return { items, pages, rateLimited: true, error: `RATE_LIMIT:${status}` }
    if (status === 404) return { items, pages, error: t().invalidChannelId }
    if (status !== 200) return { items, pages, error: scrub(`HTTP ${status}`) }

    const body = json as {
      nextPageToken?: string
      items?: Array<{
        snippet?: {
          title?: string
          publishedAt?: string
          resourceId?: { videoId?: string }
          thumbnails?: Record<string, { url?: string }>
        }
      }>
    }
    const batch = body.items ?? []
    let crossed = false
    for (const row of batch) {
      const videoId = row.snippet?.resourceId?.videoId
      const publishedAt = Date.parse(row.snippet?.publishedAt || '')
      if (!videoId || !Number.isFinite(publishedAt)) continue
      if (publishedAt < cutoff) {
        crossed = true
        continue
      }
      const thumbs = row.snippet?.thumbnails
      const thumb =
        thumbs?.high?.url || thumbs?.medium?.url || thumbs?.default?.url || ''
      items.push({
        videoId,
        title: row.snippet?.title || videoId,
        publishedAt,
        thumbnailUrl: thumb,
      })
    }
    if (crossed || !body.nextPageToken || !batch.length) break
    pageToken = body.nextPageToken
  }
  return { items, pages }
}

async function fillStats(
  items: PlaylistItem[],
  apiKey: string,
  spend: Spend,
): Promise<{ stats: Map<string, { views: number; duration: number | null }>; fatal?: ApiFatal; rateLimited?: boolean; error?: string }> {
  const stats = new Map<string, { views: number; duration: number | null }>()
  for (let i = 0; i < items.length; i += 50) {
    const ids = items.slice(i, i + 50).map((v) => v.videoId).join(',')
    if (!ids) continue
    const { status, json, reason } = await apiGet(
      'videos',
      { part: 'statistics,contentDetails', id: ids, maxResults: '50' },
      apiKey,
      spend,
    )
    const fatal = fatalOf(reason)
    if (fatal) return { stats, fatal, error: fatal === 'quota' ? t().quotaExceeded : t().invalidApiKey }
    if (isRateLimit(status, reason)) return { stats, rateLimited: true, error: `RATE_LIMIT:${status}` }
    if (status !== 200) return { stats, error: scrub(`HTTP ${status}`) }
    const body = json as {
      items?: Array<{
        id?: string
        statistics?: { viewCount?: string }
        contentDetails?: { duration?: string }
      }>
    }
    for (const row of body.items ?? []) {
      if (!row.id) continue
      const views = Number(row.statistics?.viewCount)
      stats.set(row.id, {
        views: Number.isFinite(views) ? views : 0,
        duration: parseIsoDuration(row.contentDetails?.duration),
      })
    }
  }
  return { stats }
}

/** Durations for existing rows. One videos.list call per 50 ids. */
export async function fetchDurationsViaDataApi(
  videoIds: string[],
  apiKey: string,
  spend: Spend = () => {},
): Promise<{
  durations: Array<{ videoId: string; durationSeconds: number }>
  units: number
  fatal?: ApiFatal
  error?: string
}> {
  const key = apiKey.trim()
  const ids = [...new Set(videoIds.filter(Boolean))]
  if (!key) return { durations: [], units: 0, fatal: 'key', error: t().missingApiKey }
  if (!ids.length) return { durations: [], units: 0 }
  let units = 0
  const count: Spend = (n) => {
    units += n
    spend(n)
  }
  const durations: Array<{ videoId: string; durationSeconds: number }> = []
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50).join(',')
    const { status, json, reason } = await apiGet(
      'videos',
      { part: 'contentDetails', id: batch, maxResults: '50' },
      key,
      count,
    )
    const fatal = fatalOf(reason)
    if (fatal) {
      return {
        durations,
        units,
        fatal,
        error: fatal === 'quota' ? t().quotaExceeded : t().invalidApiKey,
      }
    }
    if (status !== 200) return { durations, units, error: scrub(`HTTP ${status}`) }
    const body = json as {
      items?: Array<{ id?: string; contentDetails?: { duration?: string } }>
    }
    for (const row of body.items ?? []) {
      const duration = parseIsoDuration(row.contentDetails?.duration)
      if (!row.id || duration == null || duration <= 0) continue
      durations.push({ videoId: row.id, durationSeconds: duration })
    }
  }
  return { durations, units }
}

export async function fetchChannelViaDataApi(
  channel: Channel,
  apiKey: string,
  now = Date.now(),
  spend: Spend = () => {},
): Promise<DataApiChannelResult> {
  const key = apiKey.trim()
  if (!key) return { videos: [], pages: 0, units: 0, error: t().missingApiKey, fatal: 'key' }
  if (!channel.channelId.startsWith('UC')) {
    return { videos: [], pages: 0, units: 0, error: t().invalidChannelId }
  }
  const playlistId = uploadsPlaylistId(channel.channelId)
  if (!playlistId) return { videos: [], pages: 0, units: 0, error: t().invalidChannelId }

  let units = 0
  const count: Spend = (n) => {
    units += n
    spend(n)
  }
  const cutoff = cutoffForDays(FETCH_WINDOW_DAYS, now)
  const listed = await listRecentUploads(playlistId, key, cutoff, count)
  if (listed.fatal || listed.error) {
    return {
      videos: [],
      pages: listed.pages,
      units,
      error: listed.error,
      fatal: listed.fatal,
      rateLimited: listed.rateLimited,
    }
  }
  const filled = await fillStats(listed.items, key, count)
  if (filled.fatal || filled.error) {
    return {
      videos: [],
      pages: listed.pages,
      units,
      error: filled.error,
      fatal: filled.fatal,
      rateLimited: filled.rateLimited,
    }
  }

  const videos: Video[] = listed.items.map((item) => {
    const stat = filled.stats.get(item.videoId)
    const duration = stat?.duration ?? null
    const isShort =
      titleLooksLikeShort(item.title) ||
      (duration != null && duration > 0 && duration <= SHORT_MAX_SECONDS)
    return {
      videoId: item.videoId,
      channelId: channel.channelId,
      channelName: dedupeChannelName(channel.name || channel.channelId),
      title: item.title,
      publishedAt: item.publishedAt,
      viewCount: stat?.views ?? 0,
      thumbnailUrl: normalizeThumbnailUrl(item.videoId, item.thumbnailUrl),
      isShort,
      durationSeconds: duration ?? undefined,
      fetchedAt: now,
    }
  })
  return { videos, pages: listed.pages, units }
}
