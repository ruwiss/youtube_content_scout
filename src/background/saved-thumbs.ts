import type { SavedThumb } from '../shared/types'
import { t } from '../shared/i18n'
import { dedupeChannelName } from '../shared/channel-display'
import {
  channelBaseline,
  needsStats,
  parseVideoInput,
  thumbImageUrls,
  videoUrl,
  type BaselineSample,
} from '../shared/saved-thumbs'
import {
  fetchChannelStatsViaDataApi,
  fetchRecentUploadViews,
  fetchVideoDetailsViaDataApi,
} from '../youtube/data-api'
import {
  addQuotaUnits,
  addSavedThumb,
  getSavedThumbs,
  getSettings,
  patchSavedThumbs,
  removeSavedThumb,
} from '../db/schema'
import { removeThumbImage, writeThumbImage } from '../db/thumb-images'

async function toDataUrl(res: Response): Promise<string> {
  const bytes = new Uint8Array(await res.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return `data:${res.headers.get('content-type') || 'image/jpeg'};base64,${btoa(binary)}`
}

/** Largest available cover as a data URL (missing sizes answer 404). */
async function downloadThumb(urls: string[]): Promise<string | undefined> {
  for (const url of urls) {
    try {
      const res = await fetch(url, { credentials: 'omit' })
      if (res.ok) return await toDataUrl(res)
    } catch {
      /* try the next size */
    }
  }
  return undefined
}

/** Title and channel without an API key. */
async function fetchOembed(videoId: string): Promise<{ title?: string; author_name?: string }> {
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl({ videoId }))}`
    const res = await fetch(url, { credentials: 'omit' })
    return res.ok ? await res.json() : {}
  } catch {
    return {}
  }
}

/**
 * Store the image itself, not just its address: covers get swapped and videos
 * get deleted. Stats follow through refreshSavedThumbs, so a missing key or
 * spent quota never costs the user the cover.
 */
export async function saveThumb(
  input: string,
  hints: { title?: string; imageUrl?: string } = {},
): Promise<{ thumb: SavedThumb; existed: boolean }> {
  const ref = parseVideoInput(input)
  if (!ref) throw new Error(t().thumbInvalidInput)
  const existing = (await getSavedThumbs()).find((x) => x.videoId === ref.videoId)
  if (existing) return { thumb: existing, existed: true }

  const [image, info] = await Promise.all([
    downloadThumb(thumbImageUrls(ref, hints.imageUrl)),
    fetchOembed(ref.videoId),
  ])
  if (!image) throw new Error(t().thumbDownloadFailed)

  const thumb: SavedThumb = {
    ...ref,
    title: info.title || hints.title?.trim() || ref.videoId,
    channelName: dedupeChannelName(info.author_name || ''),
    savedAt: Date.now(),
  }
  await writeThumbImage(ref.videoId, image)
  await addSavedThumb(thumb)
  return { thumb, existed: false }
}

export async function removeThumb(videoId: string): Promise<void> {
  await removeSavedThumb(videoId)
  await removeThumbImage(videoId)
}

/**
 * Read current views, and for covers that have none yet, the channel's typical
 * views and subscribers at this moment. Those two stay frozen afterwards.
 * Returns an error text when the run stopped early.
 */
export async function refreshSavedThumbs(
  opts: { staleOnly?: boolean; videoIds?: string[] } = {},
): Promise<string | undefined> {
  const apiKey = (await getSettings()).youtubeApiKey?.trim() || ''
  const all = await getSavedThumbs()
  const due = all.filter(
    (x) =>
      (!opts.videoIds || opts.videoIds.includes(x.videoId)) &&
      (!opts.staleOnly || needsStats(x) || (!x.baselineAt && !x.gone)),
  )
  if (!due.length) return undefined
  if (!apiKey) return t().missingApiKey

  const res = await fetchVideoDetailsViaDataApi(
    due.map((x) => x.videoId),
    apiKey,
  )
  await addQuotaUnits(res.units)
  const now = Date.now()
  await patchSavedThumbs(
    new Map(
      res.checked.map((id) => [
        id,
        (prev: SavedThumb): SavedThumb => {
          const d = res.details.get(id)
          if (!d) return { ...prev, gone: true, statsAt: prev.statsAt ?? now }
          const views = d.views ?? prev.views
          return {
            ...prev,
            title: d.title,
            channelId: d.channelId || prev.channelId,
            channelName: d.channelName || prev.channelName,
            publishedAt: d.publishedAt ?? prev.publishedAt,
            isShort: prev.isShort || d.isShort,
            views,
            statsAt: now,
            firstViews: prev.firstViews ?? views,
            firstStatsAt: prev.firstStatsAt ?? now,
            gone: undefined,
          }
        },
      ]),
    ),
  )
  if (res.error) return res.error

  // Covers from the same channel share one lookup.
  const byChannel = new Map<string, string[]>()
  for (const x of due) {
    const channelId = res.details.get(x.videoId)?.channelId
    if (x.baselineAt || !channelId) continue
    byChannel.set(channelId, [...(byChannel.get(channelId) ?? []), x.videoId])
  }
  if (!byChannel.size) return undefined

  const stats = await fetchChannelStatsViaDataApi([...byChannel.keys()], apiKey)
  await addQuotaUnits(stats.units)
  if (stats.error) return stats.error
  const subscribers = new Map(stats.stats.map((s) => [s.channelId, s.subscriberCount]))

  for (const [channelId, videoIds] of byChannel) {
    const uploads = await fetchRecentUploadViews(channelId, apiKey)
    await addQuotaUnits(uploads.units)
    if (uploads.error) return uploads.error
    const samples: BaselineSample[] = uploads.samples
    await patchSavedThumbs(
      new Map(
        videoIds.map((id) => [
          id,
          (prev: SavedThumb): SavedThumb => ({
            ...prev,
            baselineViews: channelBaseline(samples, prev, now),
            baselineAt: now,
            subscribers: subscribers.get(channelId),
          }),
        ]),
      ),
    )
  }
  return undefined
}
