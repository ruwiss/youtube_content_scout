import {
  FETCH_WINDOW_DAYS,
  INNERTUBE_API_KEY,
  INNERTUBE_CLIENT_VERSION,
  MAX_PAGES_PER_CHANNEL,
  REQUEST_TIMEOUT_MS,
  URLS,
} from '../shared/constants'
import type { Channel, DayWindow, Video } from '../shared/types'
import { dedupeChannelName } from '../shared/channel-display'
import { cutoffForDays } from '../shared/filter-sort'
import { t } from '../shared/i18n'
import { parseLengthSecondsFromHtml, SHORT_MAX_SECONDS } from '../shared/parse-helpers'
import { normalizeThumbnailUrl } from '../shared/thumbnails'
import {
  parseBrowseResponse,
  parseChannelVideosPage,
  type ParsedVideoItem,
} from './parse'
import { fetchChannelMeta } from './enrich-channel'
import { fetchChannelRss, type RssVideo } from './rss'

export interface ChannelFetchResult {
  channelId: string
  videos: Video[]
  pages: number
  error?: string
  /** Soft: reachable but no recent videos — treat as OK */
  emptyOk?: boolean
  meta?: {
    title?: string
    avatarUrl?: string
    handle?: string
  }
}

interface ClientContext {
  apiKey: string
  clientVersion: string
}

let sharedContext: ClientContext = {
  apiKey: INNERTUBE_API_KEY,
  clientVersion: INNERTUBE_CLIENT_VERSION,
}

const VIDEOS_TAB_PARAMS = 'EgZ2aWRlb3PyBgQKAjoA'

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } finally {
    clearTimeout(t)
  }
}

function toVideo(item: ParsedVideoItem, channel: Channel, now: number): Video {
  return {
    videoId: item.videoId,
    channelId: channel.channelId,
    channelName: dedupeChannelName(channel.name || channel.channelId),
    title: item.title,
    publishedAt: item.publishedAt && item.publishedAt > 0 ? item.publishedAt : now,
    viewCount: item.viewCount,
    thumbnailUrl: normalizeThumbnailUrl(item.videoId, item.thumbnailUrl),
    isShort: item.isShort,
    durationSeconds: item.durationSeconds ?? undefined,
    fetchedAt: now,
  }
}

function allOlderThan(items: ParsedVideoItem[], cutoff: number): boolean {
  const dated = items.filter((v) => v.publishedAt != null)
  if (!dated.length) return false
  return dated.every((v) => (v.publishedAt as number) < cutoff)
}

function mergeRss(collected: ParsedVideoItem[], rss: RssVideo[]): void {
  if (!rss.length) return
  const byId = new Map(rss.map((r) => [r.videoId, r]))
  for (const item of collected) {
    const r = byId.get(item.videoId)
    if (!r) continue
    item.publishedAt = r.publishedAt
    if (!item.viewCount && r.viewCount) item.viewCount = r.viewCount
    if (!item.thumbnailUrl && r.thumbnailUrl) item.thumbnailUrl = r.thumbnailUrl
    if (r.isShort) item.isShort = true
  }
  const seen = new Set(collected.map((v) => v.videoId))
  for (const r of rss) {
    if (seen.has(r.videoId)) continue
    collected.push({
      videoId: r.videoId,
      title: r.title,
      publishedAt: r.publishedAt,
      viewCount: r.viewCount,
      thumbnailUrl: r.thumbnailUrl,
      isShort: r.isShort,
      durationSeconds: null,
    })
  }
}

function browseHeaders(ctx: ClientContext): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'Accept-Language': 'en',
    'X-Youtube-Client-Name': '1',
    'X-Youtube-Client-Version': ctx.clientVersion,
  }
}

async function postBrowse(
  body: Record<string, unknown>,
  ctx: ClientContext,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<unknown> {
  const url = `${URLS.innertubeBrowse}?key=${encodeURIComponent(ctx.apiKey)}&prettyPrint=false`
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      credentials: 'omit',
      headers: browseHeaders(ctx),
      body: JSON.stringify(body),
    },
    timeoutMs,
  )
  if (res.status === 429 || res.status === 503) {
    throw new Error(`RATE_LIMIT:${res.status}`)
  }
  if (!res.ok) throw new Error(`Browse HTTP ${res.status}`)
  return res.json()
}

export async function fetchVideoDurationSeconds(videoId: string): Promise<number | null> {
  if (!videoId) return null
  try {
    const page = await fetchWithTimeout(
      `${URLS.youtubeOrigin}/watch?v=${encodeURIComponent(videoId)}&hl=en&bpctr=9999999999`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { 'Accept-Language': 'en' },
      },
      10_000,
    )
    if (page.ok) {
      const fromHtml = parseLengthSecondsFromHtml(await page.text())
      if (fromHtml != null) return fromHtml
    }
  } catch {
    /* fall through to player */
  }
  try {
    const url = `${URLS.innertubePlayer}?key=${encodeURIComponent(sharedContext.apiKey)}&prettyPrint=false`
    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...browseHeaders(sharedContext),
          Referer: `${URLS.youtubeOrigin}/watch?v=${videoId}`,
        },
        body: JSON.stringify({
          context: clientContext(sharedContext),
          videoId,
        }),
      },
      8_000,
    )
    if (!res.ok) return null
    const json = (await res.json()) as {
      videoDetails?: { lengthSeconds?: string | number }
      microformat?: { playerMicroformatRenderer?: { lengthSeconds?: string | number } }
    }
    const raw =
      json.videoDetails?.lengthSeconds ??
      json.microformat?.playerMicroformatRenderer?.lengthSeconds
    const n = Number(raw)
    if (Number.isFinite(n) && n > 0 && n < 24 * 3600) return Math.floor(n)
  } catch {
    /* ignore */
  }
  return null
}

export async function fillMissingDurations(items: ParsedVideoItem[], limit = 12): Promise<void> {
  const need = items.filter((v) => !(v.durationSeconds && v.durationSeconds > 0)).slice(0, limit)
  if (!need.length) return
  let cursor = 0
  const workers = Math.min(4, need.length)
  async function worker() {
    while (cursor < need.length) {
      const item = need[cursor++]
      const d = await fetchVideoDurationSeconds(item.videoId)
      if (d != null) item.durationSeconds = d
    }
  }
  await Promise.all(Array.from({ length: workers }, () => worker()))
}

function clientContext(ctx: ClientContext) {
  return {
    client: {
      clientName: 'WEB',
      clientVersion: ctx.clientVersion,
      hl: 'en',
      gl: 'US',
    },
  }
}

/** UC… → uploads playlist UU… */
function uploadsPlaylistId(ucid: string): string | null {
  if (!ucid.startsWith('UC') || ucid.length < 10) return null
  return `UU${ucid.slice(2)}`
}

async function browseVideosTab(
  channelId: string,
  ctx: ClientContext,
  now: number,
  timeoutMs?: number,
): Promise<{ videos: ParsedVideoItem[]; continuation: string | null }> {
  const json = await postBrowse(
    {
      context: clientContext(ctx),
      browseId: channelId,
      params: VIDEOS_TAB_PARAMS,
    },
    ctx,
    timeoutMs,
  )
  const parsed = parseBrowseResponse(json, now)
  return { videos: parsed.videos, continuation: parsed.continuation }
}

async function browseUploadsPlaylist(
  channelId: string,
  ctx: ClientContext,
  now: number,
  timeoutMs?: number,
): Promise<{ videos: ParsedVideoItem[]; continuation: string | null }> {
  const uu = uploadsPlaylistId(channelId)
  if (!uu) return { videos: [], continuation: null }
  // Playlist browse: VL + playlist id
  const json = await postBrowse(
    {
      context: clientContext(ctx),
      browseId: `VL${uu}`,
    },
    ctx,
    timeoutMs,
  )
  const parsed = parseBrowseResponse(json, now)
  return { videos: parsed.videos, continuation: parsed.continuation }
}

async function browseContinuation(
  token: string,
  ctx: ClientContext,
  now: number,
  timeoutMs?: number,
): Promise<{ videos: ParsedVideoItem[]; continuation: string | null }> {
  const json = await postBrowse(
    {
      context: clientContext(ctx),
      continuation: token,
    },
    ctx,
    timeoutMs,
  )
  const parsed = parseBrowseResponse(json, now)
  return { videos: parsed.videos, continuation: parsed.continuation }
}

function videosPageUrl(channel: Channel): string {
  if (channel.handle) {
    return `${URLS.youtubeOrigin}/${channel.handle}/videos?hl=en&gl=US`
  }
  if (channel.channelId.startsWith('@')) {
    return `${URLS.youtubeOrigin}/${channel.channelId}/videos?hl=en&gl=US`
  }
  if (channel.url?.includes('youtube.com/')) {
    const base = channel.url.replace(/\/$/, '').split('?')[0]
    if (base.includes('/@') || base.includes('/channel/')) {
      return `${base}/videos?hl=en&gl=US`
    }
  }
  return `${URLS.youtubeOrigin}/channel/${channel.channelId}/videos?hl=en&gl=US`
}

async function htmlVideosPage(
  channel: Channel,
  now: number,
  timeoutMs = 18_000,
): Promise<{ videos: ParsedVideoItem[]; continuation: string | null }> {
  const pageRes = await fetchWithTimeout(
    videosPageUrl(channel),
    {
      method: 'GET',
      // Extension host permission + user session → better resolve / fewer consent walls
      credentials: 'include',
      headers: {
        'Accept-Language': 'en',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      },
    },
    timeoutMs,
  )
  if (pageRes.status === 429 || pageRes.status === 503) {
    throw new Error(`RATE_LIMIT:${pageRes.status}`)
  }
  if (!pageRes.ok) throw new Error(`HTTP ${pageRes.status}`)
  const html = await pageRes.text()
  if (/this channel (doesn.t|does not) exist|channel is unavailable|kullanılamıyor/i.test(html)) {
    return { videos: [], continuation: null }
  }
  const first = parseChannelVideosPage(html, now)
  if (first.clientVersion) sharedContext.clientVersion = first.clientVersion
  if (first.apiKey) sharedContext.apiKey = first.apiKey
  return { videos: first.videos, continuation: first.continuation }
}

async function firstPageMultiStrategy(
  channel: Channel,
  now: number,
  deep: boolean,
): Promise<{ videos: ParsedVideoItem[]; continuation: string | null; lastError?: string }> {
  const timeout = deep ? 20_000 : REQUEST_TIMEOUT_MS
  const errors: string[] = []
  const ucid = channel.channelId.startsWith('UC') ? channel.channelId : null

  const usable = (r: { videos: ParsedVideoItem[] }) =>
    r.videos.some((v) => v.publishedAt != null)

  // 1) Videos tab browse (needs UC)
  if (ucid) {
    try {
      const r = await browseVideosTab(ucid, sharedContext, now, timeout)
      if (usable(r)) return r
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.startsWith('RATE_LIMIT')) throw e
      errors.push(msg)
    }

    // 2) Uploads playlist
    try {
      const r = await browseUploadsPlaylist(ucid, sharedContext, now, timeout)
      if (usable(r)) return r
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.startsWith('RATE_LIMIT')) throw e
      errors.push(msg)
    }
  }

  // 3) HTML videos page (works with @handle or UC)
  try {
    const r = await htmlVideosPage(channel, now, deep ? 22_000 : 15_000)
    return r // empty is valid
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (msg.startsWith('RATE_LIMIT')) throw e
    errors.push(msg)
  }

  return {
    videos: [],
    continuation: null,
    lastError: errors[errors.length - 1] || t().emptyResponse,
  }
}

/**
 * Fetch videos for a channel within the rolling 7-day cache window.
 * @param deep — extra strategies + longer timeouts (error retry)
 */
export async function fetchChannelVideosInWindow(
  channel: Channel,
  days: DayWindow,
  now = Date.now(),
  opts?: { deep?: boolean },
): Promise<ChannelFetchResult> {
  void days
  const deep = Boolean(opts?.deep)
  const fetchCutoff = cutoffForDays(FETCH_WINDOW_DAYS, now)
  const collected: ParsedVideoItem[] = []
  let pages = 0

  try {
    if (!channel.channelId.startsWith('UC') && !channel.channelId.startsWith('@') && !channel.handle) {
      return {
        channelId: channel.channelId,
        videos: [],
        pages: 0,
        error: t().invalidChannelId,
      }
    }

    const first = await firstPageMultiStrategy(channel, now, deep)
    pages = 1
    collected.push(...first.videos)
    let continuation = first.continuation

    // Newest-first page with no parseable dates: keep the page, stop paging.
    if (collected.length && collected.every((v) => v.publishedAt == null)) {
      collected.forEach((v, i) => {
        v.publishedAt = now - i * 3_600_000
      })
      continuation = null
    }

    if (first.videos.length && allOlderThan(first.videos, fetchCutoff)) {
      continuation = null
    }

    while (continuation && pages < MAX_PAGES_PER_CHANNEL) {
      const lastBatch = collected.slice(-40)
      if (lastBatch.length && allOlderThan(lastBatch, fetchCutoff)) break

      try {
        const next = await browseContinuation(
          continuation,
          sharedContext,
          now,
          deep ? 18_000 : REQUEST_TIMEOUT_MS,
        )
        pages++
        if (!next.videos.length) break
        collected.push(...next.videos)
        if (allOlderThan(next.videos, fetchCutoff)) break
        continuation = next.continuation
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        if (msg.startsWith('RATE_LIMIT')) {
          const rss = await fetchChannelRss(channel.channelId)
          mergeRss(collected, rss)
          await fillMissingDurations(collected)
          const mapped = mapItems(collected, channel, now, fetchCutoff)
          return {
            channelId: channel.channelId,
            videos: mapped,
            pages,
            error: mapped.length ? undefined : msg,
            emptyOk: mapped.length === 0,
          }
        }
        break
      }
    }

    const rss = await fetchChannelRss(channel.channelId)
    mergeRss(collected, rss)

    if (collected.some((v) => !v.durationSeconds)) {
      try {
        const htmlPage = await htmlVideosPage(channel, now, 15_000)
        const byId = new Map(htmlPage.videos.map((v) => [v.videoId, v]))
        for (const item of collected) {
          const h = byId.get(item.videoId)
          if (!h) continue
          if (!item.durationSeconds && h.durationSeconds) item.durationSeconds = h.durationSeconds
          if (h.isShort) item.isShort = true
        }
      } catch {
        /* html duration merge is best-effort */
      }
    }

    await fillMissingDurations(collected)
    for (const item of collected) {
      if (
        !item.isShort &&
        item.durationSeconds != null &&
        item.durationSeconds > 0 &&
        item.durationSeconds <= SHORT_MAX_SECONDS
      ) {
        item.isShort = true
      }
    }

    const mapped = mapItems(collected, channel, now, fetchCutoff)

    // Enrich avatar/title when missing (helps channel list)
    let meta: ChannelFetchResult['meta']
    if (deep || !channel.avatarUrl || channel.name === channel.channelId) {
      const m = await fetchChannelMeta(channel.channelId, channel.url)
      meta = {
        title: m.title,
        avatarUrl: m.avatarUrl,
        handle: m.handle,
      }
    }

    // Reachable + zero videos in window = success (not a permanent error)
    if (!mapped.length && !collected.length && first.lastError && !deep) {
      // First attempt failed hard — still try soft emptyOk only after deep? mark error
      return {
        channelId: channel.channelId,
        videos: [],
        pages,
        error: first.lastError,
        meta,
      }
    }

    return {
      channelId: channel.channelId,
      videos: mapped,
      pages,
      emptyOk: mapped.length === 0,
      meta,
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const friendly =
      msg === 'The user aborted a request.' || msg.includes('AbortError')
        ? t().timeout
        : msg
    if (!msg.startsWith('RATE_LIMIT')) {
      const rss = await fetchChannelRss(channel.channelId)
      if (rss.length) {
        const collected: ParsedVideoItem[] = []
        mergeRss(collected, rss)
        const mapped = mapItems(collected, channel, now, cutoffForDays(FETCH_WINDOW_DAYS, now))
        if (mapped.length) {
          return { channelId: channel.channelId, videos: mapped, pages, emptyOk: false }
        }
      }
    }
    return { channelId: channel.channelId, videos: [], pages, error: friendly }
  }
}

function mapItems(
  items: ParsedVideoItem[],
  channel: Channel,
  now: number,
  fetchCutoff: number,
): Video[] {
  const seen = new Set<string>()
  const out: Video[] = []
  for (const item of items) {
    if (seen.has(item.videoId)) continue
    seen.add(item.videoId)
    if (item.publishedAt != null && item.publishedAt < fetchCutoff) continue
    out.push(toVideo(item, channel, now))
  }
  return out
}

export function channelsNeedingRefresh(
  channels: Channel[],
  mode: 'cache-only' | 'stale-only' | 'bootstrap' | 'force' | 'errors-only',
  feedTtlMs: number,
  now = Date.now(),
): Channel[] {
  if (mode === 'cache-only') return []
  if (mode === 'errors-only') {
    return channels.filter((c) => c.feedStatus === 'error' || c.feedStatus === 'pending')
  }
  if (mode === 'force' || mode === 'bootstrap') return channels
  return channels.filter((c) => {
    if (!c.feedFetchedAt) return true
    if (c.feedStatus === 'error' || c.feedStatus === 'pending') return true
    if (!feedTtlMs || !Number.isFinite(feedTtlMs)) return false
    return now - c.feedFetchedAt > feedTtlMs
  })
}
