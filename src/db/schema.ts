import Dexie, { type Table } from 'dexie'
import type { AppSettings, Channel, Video } from '../shared/types'
import { DEFAULT_SETTINGS, MIN_FEED_TTL_MS } from '../shared/constants'
import { dedupeChannelName } from '../shared/channel-display'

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
  // Never allow cache shorter than 1 hour
  if (!merged.feedTtlMs || merged.feedTtlMs < MIN_FEED_TTL_MS) {
    merged.feedTtlMs = MIN_FEED_TTL_MS
  }
  return merged
}

export async function setSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings()
  const next = { ...current, ...partial }
  if (!next.feedTtlMs || next.feedTtlMs < MIN_FEED_TTL_MS) {
    next.feedTtlMs = MIN_FEED_TTL_MS
  }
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

  const merged = channels.map((incoming) => {
    const prev = byId.get(incoming.channelId)
    return normalizeChannel({
      ...incoming,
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
  await db.videos.bulkPut(videos)
}

export async function getAllVideos(): Promise<Video[]> {
  return db.videos.toArray()
}

/** Videos only from currently enabled channels. */
export async function getVideosForEnabledChannels(): Promise<Video[]> {
  const enabled = await getEnabledChannels()
  const ids = new Set(enabled.map((c) => c.channelId))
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
