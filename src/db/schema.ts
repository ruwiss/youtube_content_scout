import type { AppSettings, Channel, Video } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/constants'
import { dedupeChannelName } from '../shared/channel-display'
import { SHORT_MAX_SECONDS, titleLooksLikeShort } from '../shared/parse-helpers'
import { DAILY_QUOTA_UNITS, pacificDateKey, quotaRemaining } from '../youtube/quota'

export interface MetaRow {
  key: string
  value: unknown
}

/**
 * Storage layer backed by chrome.storage.local.
 *
 * IndexedDB is unusable in the service worker on some machines (every
 * request stalls silently — see the "merge complete timed out" saga);
 * chrome.storage.local works there and, with the unlimitedStorage
 * permission, has no practical size limit for this dataset.
 */

const K = {
  channels: 'store.channels',
  videos: 'store.videos',
  meta: 'store.meta',
} as const

/** Legacy backup keys from the IndexedDB era — imported once if the store is empty. */
const BACKUP_META = 'ytcs-backup-meta'
const BACKUP_CHANNELS = 'ytcs-backup-channels'
const BACKUP_APPMETA = 'ytcs-backup-appmeta'
const BACKUP_CHUNK = 'ytcs-backup-videos-'

function area(): chrome.storage.StorageArea {
  return chrome.storage.local
}

/** Serialize read-modify-write operations: storage has no transactions. */
let chain: Promise<unknown> = Promise.resolve()

function enqueue<T>(op: () => Promise<T>): Promise<T> {
  const run = chain.then(op, op)
  chain = run.catch(() => {})
  return run
}

async function readChannelsRaw(): Promise<Channel[]> {
  const r = await area().get(K.channels)
  return (r[K.channels] as Channel[] | undefined) ?? []
}

async function writeChannelsRaw(list: Channel[]): Promise<void> {
  await area().set({ [K.channels]: list })
}

async function readVideosRaw(): Promise<Video[]> {
  const r = await area().get(K.videos)
  return (r[K.videos] as Video[] | undefined) ?? []
}

async function writeVideosRaw(list: Video[]): Promise<void> {
  await area().set({ [K.videos]: list })
}

async function readMetaRaw(): Promise<Record<string, unknown>> {
  const r = await area().get(K.meta)
  return (r[K.meta] as Record<string, unknown> | undefined) ?? {}
}

async function writeMetaRaw(meta: Record<string, unknown>): Promise<void> {
  await area().set({ [K.meta]: meta })
}

let opened = false

/** Warm-up + one-time import of legacy backups. Replaces the old db.open(). */
export async function openDb(): Promise<void> {
  if (opened) return
  opened = true
  await restoreBackupIfEmpty()
}

export function scheduleBackup(): void {
  /* no-op: storage.local IS the store */
}

export async function writeBackup(): Promise<void> {
  /* no-op: kept for call-site compatibility */
}

export async function restoreBackupIfEmpty(): Promise<boolean> {
  const storeChannels = await readChannelsRaw()
  const storeVideos = await readVideosRaw()
  if (storeChannels.length && storeVideos.length) return false
  const head = await area().get(BACKUP_META)
  const info = head[BACKUP_META] as { videoChunks?: number } | undefined
  if (!info) return false
  const data = await area().get([BACKUP_CHANNELS, BACKUP_APPMETA])
  const channels = (data[BACKUP_CHANNELS] as Channel[] | undefined) ?? []
  const metaRows = (data[BACKUP_APPMETA] as MetaRow[] | undefined) ?? []
  const videos: Video[] = []
  const chunks = info.videoChunks ?? 0
  for (let i = 0; i < chunks; i++) {
    const part = (await area().get(`${BACKUP_CHUNK}${i}`))[`${BACKUP_CHUNK}${i}`] as
      | Video[]
      | undefined
    if (part?.length) videos.push(...part)
  }
  if (!channels.length && !videos.length) return false
  if (!storeChannels.length && channels.length) await writeChannelsRaw(channels)
  if (!storeVideos.length && videos.length) await writeVideosRaw(videos)
  const meta = await readMetaRaw()
  if (!Object.keys(meta).length && metaRows.length) {
    await writeMetaRaw(Object.fromEntries(metaRows.map((r) => [r.key, r.value])))
  }
  return true
}

function normalizeChannel(c: Channel): Channel {
  return {
    ...c,
    name: dedupeChannelName(c.name || c.channelId),
    enabled: c.enabled !== false,
  }
}

/**
 * v2: new default filter set (3 days · 5K+ views · 5m+ · ≤1h). Applied once
 * over stored settings so existing installs pick the new defaults up.
 */
const SETTINGS_VERSION = 2

export async function getSettings(): Promise<AppSettings> {
  const meta = await readMetaRaw()
  const stored = meta['settings'] as Partial<AppSettings> | undefined
  const version = typeof meta['settingsVersion'] === 'number' ? meta['settingsVersion'] : 1
  let merged = { ...DEFAULT_SETTINGS, ...stored }
  if (version < SETTINGS_VERSION) {
    merged = {
      ...merged,
      defaultDays: DEFAULT_SETTINGS.defaultDays,
      minViews: DEFAULT_SETTINGS.minViews,
      minDurationSec: DEFAULT_SETTINGS.minDurationSec,
      maxDurationSec: DEFAULT_SETTINGS.maxDurationSec,
    }
    await enqueue(async () => {
      const m = await readMetaRaw()
      m['settings'] = { ...stored, ...{
        defaultDays: merged.defaultDays,
        minViews: merged.minViews,
        minDurationSec: merged.minDurationSec,
        maxDurationSec: merged.maxDurationSec,
      } }
      m['settingsVersion'] = SETTINGS_VERSION
      await writeMetaRaw(m)
    })
  }
  merged.feedTtlMs = 0
  if (![0, 1, 3, 5, 7].includes(merged.defaultDays)) merged.defaultDays = 3
  return merged
}

export async function setSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  return enqueue(async () => {
    const meta = await readMetaRaw()
    const current = { ...DEFAULT_SETTINGS, ...(meta['settings'] as Partial<AppSettings> | undefined) }
    const next = { ...current, ...partial, feedTtlMs: 0 }
    meta['settings'] = next
    await writeMetaRaw(meta)
    return next
  })
}

export async function getMetaNumber(key: string): Promise<number | undefined> {
  const meta = await readMetaRaw()
  return typeof meta[key] === 'number' ? (meta[key] as number) : undefined
}

export async function readQuota(now = Date.now()): Promise<{ used: number; remaining: number; day: string }> {
  const day = pacificDateKey(now)
  const meta = await readMetaRaw()
  const used = meta['quotaDay'] === day && typeof meta['quotaUsed'] === 'number' ? (meta['quotaUsed'] as number) : 0
  return { used, remaining: quotaRemaining(used), day }
}

export async function addQuotaUnits(units: number, now = Date.now()): Promise<{ used: number; remaining: number; day: string }> {
  if (!units) return readQuota(now)
  return enqueue(async () => {
    const day = pacificDateKey(now)
    const meta = await readMetaRaw()
    const prev = meta['quotaDay'] === day && typeof meta['quotaUsed'] === 'number' ? (meta['quotaUsed'] as number) : 0
    const used = Math.min(DAILY_QUOTA_UNITS, prev + units)
    meta['quotaDay'] = day
    meta['quotaUsed'] = used
    await writeMetaRaw(meta)
    return { used, remaining: quotaRemaining(used), day }
  })
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await enqueue(async () => {
    const meta = await readMetaRaw()
    meta[key] = value
    await writeMetaRaw(meta)
  })
}

function channelIndexes(existing: Channel[]) {
  const byId = new Map(existing.map((c) => [c.channelId, c]))
  const byHandle = new Map(
    existing.filter((c) => c.handle).map((c) => [c.handle!.toLowerCase(), c]),
  )
  return { byId, byHandle }
}

function matchPrev(
  incoming: Channel,
  byId: Map<string, Channel>,
  byHandle: Map<string, Channel>,
): Channel | undefined {
  const handleKey = incoming.handle?.toLowerCase()
  return (
    byId.get(incoming.channelId) ||
    (handleKey ? byHandle.get(handleKey) : undefined) ||
    (incoming.channelId.startsWith('@')
      ? byHandle.get(incoming.channelId.toLowerCase())
      : undefined)
  )
}

function mergeOne(incoming: Channel, prev?: Channel): Channel {
  const channelId = prev?.channelId.startsWith('UC') ? prev.channelId : incoming.channelId
  const name =
    incoming.name && incoming.name !== incoming.channelId && incoming.name.length >= 2
      ? incoming.name
      : prev?.name && prev.name !== prev.channelId
        ? prev.name
        : incoming.name
  return normalizeChannel({
    ...incoming,
    channelId,
    name,
    handle: incoming.handle || prev?.handle,
    enabled: prev ? prev.enabled !== false : incoming.enabled !== false,
    feedFetchedAt: prev?.feedFetchedAt,
    feedStatus: prev?.feedStatus ?? incoming.feedStatus ?? 'pending',
    feedError: prev?.feedError,
    avatarUrl: incoming.avatarUrl || prev?.avatarUrl,
    url: incoming.handle
      ? `https://www.youtube.com/${incoming.handle}`
      : incoming.url || prev?.url || `https://www.youtube.com/channel/${channelId}`,
  })
}

/** Insert/update without wiping enabled state or feed cache. */
export async function mergeUpsertChannels(channels: Channel[]): Promise<string[]> {
  if (!channels.length) return []
  return enqueue(async () => {
    const existing = await readChannelsRaw()
    const { byId, byHandle } = channelIndexes(existing)
    const stale = new Set<string>()
    const merged = channels.map((incoming) => {
      const prev = matchPrev(incoming, byId, byHandle)
      const next = mergeOne(incoming, prev)
      if (prev && prev.channelId !== next.channelId) stale.add(prev.channelId)
      byId.set(next.channelId, next)
      if (next.handle) byHandle.set(next.handle.toLowerCase(), next)
      return next
    })
    const next = [...byId.values()].filter((c) => !stale.has(c.channelId))
    await writeChannelsRaw(next)
    return merged.map((c) => c.channelId)
  })
}

export async function pruneChannelsNotIn(keepIds: string[]): Promise<void> {
  if (!keepIds.length) return
  await enqueue(async () => {
    const keep = new Set(keepIds)
    const all = await readChannelsRaw()
    const next = all.filter((c) => keep.has(c.channelId) || (c.handle && keep.has(c.handle)))
    if (next.length !== all.length) await writeChannelsRaw(next)
  })
}

/** Replace scan results but preserve enabled + feed cache fields when IDs match. */
export async function replaceChannels(channels: Channel[]): Promise<void> {
  if (!channels.length) return
  await enqueue(async () => {
    const existing = await readChannelsRaw()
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
      const channelId = prev?.channelId.startsWith('UC') ? prev.channelId : incoming.channelId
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
    const complete = merged.length >= 20 && merged.length >= existing.length * 0.6
    const base = complete ? [] : existing
    const map = new Map(base.map((c) => [c.channelId, c]))
    for (const c of merged) map.set(c.channelId, c)
    await writeChannelsRaw([...map.values()])
  })
}

export async function upsertChannels(channels: Channel[]): Promise<void> {
  if (!channels.length) return
  await enqueue(async () => {
    const all = await readChannelsRaw()
    const map = new Map(all.map((c) => [c.channelId, c]))
    for (const c of channels) map.set(c.channelId, normalizeChannel(c))
    await writeChannelsRaw([...map.values()])
  })
}

export async function getAllChannels(): Promise<Channel[]> {
  const rows = await readChannelsRaw()
  return rows.map(normalizeChannel).sort((a, b) => a.name.localeCompare(b.name, 'tr'))
}

export async function getEnabledChannels(): Promise<Channel[]> {
  const all = await getAllChannels()
  return all.filter((c) => c.enabled)
}

export async function setChannelEnabled(
  channelId: string,
  enabled: boolean,
): Promise<Channel | undefined> {
  return enqueue(async () => {
    const all = await readChannelsRaw()
    const idx = all.findIndex((c) => c.channelId === channelId)
    if (idx === -1) return undefined
    all[idx] = { ...all[idx], enabled }
    await writeChannelsRaw(all)
    return normalizeChannel(all[idx])
  })
}

export async function setChannelsEnabled(channelIds: string[], enabled: boolean): Promise<number> {
  return enqueue(async () => {
    const ids = new Set(channelIds)
    const all = await readChannelsRaw()
    let n = 0
    const next = all.map((c) => {
      if (!ids.has(c.channelId)) return c
      n++
      return { ...c, enabled }
    })
    if (n) await writeChannelsRaw(next)
    return n
  })
}

export async function setAllChannelsEnabled(enabled: boolean): Promise<number> {
  return enqueue(async () => {
    const all = await readChannelsRaw()
    await writeChannelsRaw(all.map((c) => ({ ...c, enabled })))
    return all.length
  })
}

/** Apply a partial patch to a single channel (generic update). */
export async function patchChannel(channelId: string, patch: Partial<Channel>): Promise<void> {
  await enqueue(async () => {
    const all = await readChannelsRaw()
    const idx = all.findIndex((c) => c.channelId === channelId)
    if (idx === -1) return
    all[idx] = { ...all[idx], ...patch }
    await writeChannelsRaw(all)
  })
}

export async function removeChannel(channelId: string): Promise<void> {
  await enqueue(async () => {
    const all = await readChannelsRaw()
    const next = all.filter((c) => c.channelId !== channelId)
    if (next.length !== all.length) await writeChannelsRaw(next)
  })
}

export async function upsertVideos(videos: Video[]): Promise<void> {
  if (!videos.length) return
  await enqueue(async () => {
    const all = await readVideosRaw()
    const map = new Map(all.map((v) => [v.videoId, v]))
    for (const v of videos) {
      const prev = map.get(v.videoId)
      map.set(
        v.videoId,
        prev
          ? {
              ...prev,
              ...v,
              viewCount: v.viewCount > 0 ? v.viewCount : prev.viewCount,
              publishedAt: v.publishedAt || prev.publishedAt,
              thumbnailUrl: v.thumbnailUrl || prev.thumbnailUrl,
              durationSeconds: v.durationSeconds ?? prev.durationSeconds,
              isShort: v.isShort || prev.isShort,
            }
          : v,
      )
    }
    await writeVideosRaw([...map.values()])
  })
}

/** Successful channel fetch: drop that channel's previous rows, keep the new set. */
export async function replaceChannelVideos(channelId: string, videos: Video[]): Promise<void> {
  await enqueue(async () => {
    const all = await readVideosRaw()
    const next = all.filter((v) => v.channelId !== channelId)
    if (videos.length) next.push(...videos)
    await writeVideosRaw(next)
  })
}

/** After @handle → UC resolve, keep previously stored videos attached. */
export async function remappingChannelVideos(fromId: string, toId: string): Promise<void> {
  if (!fromId || !toId || fromId === toId) return
  await enqueue(async () => {
    const all = await readVideosRaw()
    let changed = false
    const next = all.map((v) => {
      if (v.channelId !== fromId) return v
      changed = true
      return { ...v, channelId: toId }
    })
    if (changed) await writeVideosRaw(next)
  })
}

export async function getAllVideos(): Promise<Video[]> {
  return readVideosRaw()
}

/** Fix unix-seconds in place. Never replace a missing date with fetchedAt. */
export async function healStoredPublishedAt(): Promise<number> {
  return enqueue(async () => {
    const all = await readVideosRaw()
    let count = 0
    const next = all.map((v) => {
      let p = v.publishedAt
      if (typeof p !== 'number' || !Number.isFinite(p) || p <= 0) {
        p = 0
      } else if (p < 1e12) {
        p *= 1000
      }
      const short =
        v.isShort ||
        (v.durationSeconds != null && v.durationSeconds > 0 && v.durationSeconds <= SHORT_MAX_SECONDS) ||
        titleLooksLikeShort(v.title)
      if ((p && p !== v.publishedAt) || short !== v.isShort) {
        count++
        return { ...v, publishedAt: p || v.publishedAt, isShort: short }
      }
      return v
    })
    if (count) await writeVideosRaw(next)
    return count
  })
}

/** Overlay exact publish times onto existing rows (RSS repair). */
export async function patchVideoDurations(
  updates: Array<{ videoId: string; durationSeconds: number; isShort?: boolean }>,
): Promise<number> {
  if (!updates.length) return 0
  return enqueue(async () => {
    const all = await readVideosRaw()
    const map = new Map(all.map((v) => [v.videoId, v]))
    let n = 0
    for (const u of updates) {
      const prev = map.get(u.videoId)
      if (!prev) continue
      const isShort =
        u.isShort ||
        prev.isShort ||
        (u.durationSeconds > 0 && u.durationSeconds <= SHORT_MAX_SECONDS) ||
        titleLooksLikeShort(prev.title)
      if (prev.durationSeconds === u.durationSeconds && prev.isShort === isShort) continue
      map.set(u.videoId, { ...prev, durationSeconds: u.durationSeconds, isShort })
      n++
    }
    if (n) await writeVideosRaw([...map.values()])
    return n
  })
}

export async function patchVideoPublishedAt(
  updates: Array<{ videoId: string; publishedAt: number }>,
): Promise<number> {
  if (!updates.length) return 0
  return enqueue(async () => {
    const all = await readVideosRaw()
    const map = new Map(all.map((v) => [v.videoId, v]))
    let n = 0
    for (const u of updates) {
      const prev = map.get(u.videoId)
      if (!prev || prev.publishedAt === u.publishedAt) continue
      map.set(u.videoId, { ...prev, publishedAt: u.publishedAt })
      n++
    }
    if (n) await writeVideosRaw([...map.values()])
    return n
  })
}

/** Insert RSS uploads missing from the cache and overwrite publish times. */
export async function applyRssVideos(videos: Video[]): Promise<number> {
  if (!videos.length) return 0
  return enqueue(async () => {
    const all = await readVideosRaw()
    const map = new Map(all.map((v) => [v.videoId, v]))
    let n = 0
    for (const incoming of videos) {
      const prev = map.get(incoming.videoId)
      if (!prev) {
        map.set(incoming.videoId, incoming)
        n++
        continue
      }
      const publishedAt = incoming.publishedAt || prev.publishedAt
      const viewCount = incoming.viewCount > 0 ? incoming.viewCount : prev.viewCount
      if (prev.publishedAt === publishedAt && prev.viewCount === viewCount) continue
      map.set(incoming.videoId, {
        ...prev,
        publishedAt,
        viewCount,
        title: incoming.title || prev.title,
        thumbnailUrl: prev.thumbnailUrl || incoming.thumbnailUrl,
        isShort: prev.isShort || incoming.isShort,
      })
      n++
    }
    if (n) await writeVideosRaw([...map.values()])
    return n
  })
}

/** Videos only from currently enabled channels. */
export async function getVideosForEnabledChannels(): Promise<Video[]> {
  const enabled = await getEnabledChannels()
  const ids = new Set<string>()
  for (const c of enabled) {
    ids.add(c.channelId)
    if (c.handle) ids.add(c.handle)
  }
  const videos = await readVideosRaw()
  return videos.filter((v) => ids.has(v.channelId))
}

export async function updateChannelFeed(
  channelId: string,
  patch: Partial<Pick<Channel, 'feedFetchedAt' | 'feedStatus' | 'feedError'>>,
): Promise<void> {
  await patchChannel(channelId, patch)
}

export async function gcOldVideos(olderThanDays: number): Promise<number> {
  const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000
  return enqueue(async () => {
    const all = await readVideosRaw()
    const next = all.filter((v) => !v.publishedAt || v.publishedAt >= cutoff)
    const removed = all.length - next.length
    if (removed) await writeVideosRaw(next)
    return removed
  })
}

export async function countErrors(): Promise<number> {
  const all = await getAllChannels()
  return all.filter((c) => c.enabled && c.feedStatus === 'error').length
}
