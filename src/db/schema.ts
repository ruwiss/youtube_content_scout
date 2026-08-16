import Dexie, { type Table } from 'dexie'
import type { AppSettings, Channel, Video } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/constants'
import { dedupeChannelName } from '../shared/channel-display'
import { SHORT_MAX_SECONDS, titleLooksLikeShort } from '../shared/parse-helpers'

export interface MetaRow {
  key: string
  value: unknown
}

class HotSubsDB extends Dexie {
  channels!: Table<Channel, string>
  videos!: Table<Video, string>
  meta!: Table<MetaRow, string>

  constructor() {
    super('yt-hot-subs')
    this.version(1).stores({
      channels: 'channelId, name, extractedAt, feedFetchedAt, feedStatus',
      videos: 'videoId, channelId, publishedAt, viewCount, isShort, fetchedAt',
      meta: 'key',
    })
    this.version(2)
      .stores({
        channels: 'channelId, name, extractedAt, feedFetchedAt, feedStatus, enabled',
        videos: 'videoId, channelId, publishedAt, viewCount, isShort, fetchedAt',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('channels')
          .toCollection()
          .modify((c: Channel) => {
            if (typeof c.enabled !== 'boolean') c.enabled = true
          })
      })
  }
}

export const db = new HotSubsDB()

function normalizeChannel(c: Channel): Channel {
  return {
    ...c,
    name: dedupeChannelName(c.name || c.channelId),
    enabled: c.enabled !== false,
  }
}

export async function getSettings(): Promise<AppSettings> {
  const row = await db.meta.get('settings')
  const merged = { ...DEFAULT_SETTINGS, ...(row?.value as Partial<AppSettings> | undefined) }
  // Cache never expires on its own — user refreshes manually
  merged.feedTtlMs = 0
  if (![0, 1, 3, 5, 7].includes(merged.defaultDays)) merged.defaultDays = 7
  return merged
}

export async function setSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings()
  const next = { ...current, ...partial, feedTtlMs: 0 }
  await db.meta.put({ key: 'settings', value: next })
  return next
}

export async function getMetaNumber(key: string): Promise<number | undefined> {
  const row = await db.meta.get(key)
  return typeof row?.value === 'number' ? row.value : undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

/** Replace scan results but preserve enabled + feed cache fields when IDs match. */
export async function replaceChannels(channels: Channel[]): Promise<void> {
  const existing = await db.channels.toArray()
  const byId = new Map(existing.map((c) => [c.channelId, c]))
  const byHandle = new Map(
    existing.filter((c) => c.handle).map((c) => [c.handle!.toLowerCase(), c]),
  )

  const merged = channels.map((incoming) => {
    const handleKey = incoming.handle?.toLowerCase()
    const prev =
      byId.get(incoming.channelId) ||
      (handleKey ? byHandle.get(handleKey) : undefined) ||
      (incoming.channelId.startsWith('@')
        ? byHandle.get(incoming.channelId.toLowerCase())
        : undefined)
    // Keep stable UC id so existing videos stay matched after a rescan
    const channelId =
      prev?.channelId.startsWith('UC') ? prev.channelId : incoming.channelId
    return normalizeChannel({
      ...incoming,
      channelId,
      handle: incoming.handle || prev?.handle,
      enabled: prev ? prev.enabled !== false : incoming.enabled !== false,
      feedFetchedAt: prev?.feedFetchedAt,
      feedStatus: prev?.feedStatus ?? 'pending',
      feedError: prev?.feedError,
      avatarUrl: incoming.avatarUrl || prev?.avatarUrl,
    })
  })

  await db.transaction('rw', db.channels, async () => {
    await db.channels.clear()
    await db.channels.bulkPut(merged)
  })
}

export async function upsertChannels(channels: Channel[]): Promise<void> {
  await db.channels.bulkPut(channels.map(normalizeChannel))
}

export async function getAllChannels(): Promise<Channel[]> {
  const rows = await db.channels.toArray()
  return rows.map(normalizeChannel).sort((a, b) => a.name.localeCompare(b.name, 'tr'))
}

export async function getEnabledChannels(): Promise<Channel[]> {
  const all = await getAllChannels()
  return all.filter((c) => c.enabled)
}

export async function setChannelEnabled(channelId: string, enabled: boolean): Promise<Channel | undefined> {
  await db.channels.update(channelId, { enabled })
  const row = await db.channels.get(channelId)
  return row ? normalizeChannel(row) : undefined
}

export async function setChannelsEnabled(channelIds: string[], enabled: boolean): Promise<number> {
  let n = 0
  await db.transaction('rw', db.channels, async () => {
    for (const id of channelIds) {
      const updated = await db.channels.update(id, { enabled })
      n += updated
    }
  })
  return n
}

export async function setAllChannelsEnabled(enabled: boolean): Promise<number> {
  const all = await db.channels.toArray()
  await db.channels.bulkPut(all.map((c) => ({ ...c, enabled })))
  return all.length
}

export async function upsertVideos(videos: Video[]): Promise<void> {
  if (!videos.length) return
  const existing = await db.videos.bulkGet(videos.map((v) => v.videoId))
  const merged = videos.map((v, i) => {
    const prev = existing[i]
    if (!prev) return v
    return {
      ...prev,
      ...v,
      viewCount: v.viewCount > 0 ? v.viewCount : prev.viewCount,
      publishedAt: v.publishedAt || prev.publishedAt,
      thumbnailUrl: v.thumbnailUrl || prev.thumbnailUrl,
      durationSeconds: v.durationSeconds ?? prev.durationSeconds,
      isShort: v.isShort || prev.isShort,
    }
  })
  await db.videos.bulkPut(merged)
}

/** Successful channel fetch: drop that channel's previous rows, keep the new set. */
export async function replaceChannelVideos(channelId: string, videos: Video[]): Promise<void> {
  await db.transaction('rw', db.videos, async () => {
    await db.videos.where('channelId').equals(channelId).delete()
    if (videos.length) await db.videos.bulkPut(videos)
  })
}

/** After @handle → UC resolve, keep previously stored videos attached. */
export async function remappingChannelVideos(fromId: string, toId: string): Promise<void> {
  if (!fromId || !toId || fromId === toId) return
  const rows = await db.videos.where('channelId').equals(fromId).toArray()
  if (!rows.length) return
  await db.videos.bulkPut(rows.map((v) => ({ ...v, channelId: toId })))
}

export async function getAllVideos(): Promise<Video[]> {
  return db.videos.toArray()
}

/** Fix unix-seconds / zero publishedAt in place. */
export async function healStoredPublishedAt(): Promise<number> {
  const all = await db.videos.toArray()
  const next: Video[] = []
  for (const v of all) {
    let p = v.publishedAt
    if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0) {
      p = v.fetchedAt || 0
    } else if (p < 1e12) {
      p *= 1000
    }
    const short =
      v.isShort ||
      (v.durationSeconds != null && v.durationSeconds > 0 && v.durationSeconds <= SHORT_MAX_SECONDS) ||
      titleLooksLikeShort(v.title)
    if ((p && p !== v.publishedAt) || short !== v.isShort) {
      next.push({ ...v, publishedAt: p || v.publishedAt, isShort: short })
    }
  }
  if (next.length) await db.videos.bulkPut(next)
  return next.length
}

/** Overlay exact publish times onto existing rows (RSS repair). */
export async function patchVideoDurations(
  updates: Array<{ videoId: string; durationSeconds: number; isShort?: boolean }>,
): Promise<number> {
  if (!updates.length) return 0
  const rows = await db.videos.bulkGet(updates.map((u) => u.videoId))
  const next: Video[] = []
  for (let i = 0; i < updates.length; i++) {
    const prev = rows[i]
    if (!prev) continue
    const durationSeconds = updates[i].durationSeconds
    const isShort =
      updates[i].isShort ||
      prev.isShort ||
      (durationSeconds > 0 && durationSeconds <= SHORT_MAX_SECONDS) ||
      titleLooksLikeShort(prev.title)
    if (prev.durationSeconds === durationSeconds && prev.isShort === isShort) continue
    next.push({ ...prev, durationSeconds, isShort })
  }
  if (next.length) await db.videos.bulkPut(next)
  return next.length
}

export async function patchVideoPublishedAt(
  updates: Array<{ videoId: string; publishedAt: number }>,
): Promise<number> {
  if (!updates.length) return 0
  const rows = await db.videos.bulkGet(updates.map((u) => u.videoId))
  const next: Video[] = []
  for (let i = 0; i < updates.length; i++) {
    const prev = rows[i]
    if (!prev) continue
    if (prev.publishedAt === updates[i].publishedAt) continue
    next.push({ ...prev, publishedAt: updates[i].publishedAt })
  }
  if (next.length) await db.videos.bulkPut(next)
  return next.length
}

/** Videos only from currently enabled channels. */
export async function getVideosForEnabledChannels(): Promise<Video[]> {
  const enabled = await getEnabledChannels()
  const ids = new Set<string>()
  for (const c of enabled) {
    ids.add(c.channelId)
    if (c.handle) ids.add(c.handle)
  }
  const videos = await db.videos.toArray()
  return videos.filter((v) => ids.has(v.channelId))
}

export async function updateChannelFeed(
  channelId: string,
  patch: Partial<Pick<Channel, 'feedFetchedAt' | 'feedStatus' | 'feedError'>>,
): Promise<void> {
  await db.channels.update(channelId, patch)
}

export async function gcOldVideos(olderThanDays: number): Promise<number> {
  const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000
  return db.videos.where('publishedAt').below(cutoff).delete()
}

export async function countErrors(): Promise<number> {
  const all = await getAllChannels()
  return all.filter((c) => c.enabled && c.feedStatus === 'error').length
}
