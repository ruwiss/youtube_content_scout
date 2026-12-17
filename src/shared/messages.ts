import type {
  AppSettings,
  Channel,
  ChannelFolder,
  ChannelRow,
  CustomChannel,
  DayWindow,
  FetchMode,
  FetchProgress,
  MetaInfo,
  SavedThumb,
  ScanProgress,
  SortMode,
  Video,
  VideoFlags,
  VideoRow,
  VideoView,
} from './types'
import { KEEPALIVE_PORT } from './constants'

export { KEEPALIVE_PORT }

export type ExtensionMessage =
  | { type: 'dashboard:open' }
  | { type: 'channels:scan' }
  | { type: 'channels:progress'; progress: ScanProgress; channels?: Channel[] }
  | { type: 'channels:complete'; count: number }
  | { type: 'channels:error'; message: string }
  | { type: 'channels:cancel' }
  | { type: 'channels:status' }
  | { type: 'channels:status:reply'; running: boolean; progress?: ScanProgress }
  | { type: 'channels:list' }
  | { type: 'channels:list:reply'; channels: ChannelRow[] }
  /** Replace the tag list on each given channel. */
  | { type: 'channels:setTags'; channelIds: string[]; tags: string[] }
  | { type: 'channels:setTags:reply'; updated: number }
  | {
      type: 'channels:setEnabled'
      channelId: string
      enabled: boolean
    }
  | { type: 'channels:setEnabled:reply'; channel: Channel }
  | {
      type: 'channels:setEnabledBulk'
      channelIds: string[]
      enabled: boolean
    }
  | { type: 'channels:setEnabledBulk:reply'; updated: number }
  | { type: 'channels:setAllEnabled'; enabled: boolean }
  | { type: 'channels:setAllEnabled:reply'; updated: number }
  | { type: 'channels:inactive'; months: number }
  | {
      type: 'channels:inactive:reply'
      /** Enabled channels whose newest stored video is older than `months` */
      channelIds: string[]
      /** Enabled channels with no stored video — activity unknown */
      unknownCount: number
    }
  | { type: 'channels:importApply'; channelIds: string[]; handles: string[] }
  | { type: 'channels:importApply:reply'; matched: number; total: number }
  | {
      type: 'videos:fetch'
      mode?: FetchMode
      days?: DayWindow
      force?: boolean
      /** Retry only channels with feedStatus error */
      retryErrors?: boolean
    }
  | { type: 'videos:progress'; progress: FetchProgress }
  | { type: 'videos:complete'; videos: Video[]; fromCache: boolean; progress: FetchProgress }
  | { type: 'videos:error'; message: string }
  | { type: 'videos:cancel' }
  | { type: 'videos:repairDates' }
  | { type: 'videos:datesRepaired'; updated: number }
  | { type: 'videos:hydrateDurations'; videoIds: string[] }
  | { type: 'videos:durationsUpdated'; updated: number }
  | {
      type: 'videos:query'
      days: DayWindow
      hideShorts: boolean
      search?: string
      sort?: SortMode
      minViews?: number
      minVelocity?: number
      minDurationSec?: number
      maxDurationSec?: number
      /** Only videos from channels carrying this tag (case-insensitive). Empty = all. */
      tag?: string
      /** feed (default): hidden excluded · saved: saved only · hidden: hidden only */
      view?: VideoView
      /** Drop videos flagged watched (feed view only) */
      hideWatched?: boolean
    }
  | {
      type: 'videos:query:reply'
      videos: VideoRow[]
      meta: MetaInfo
      fromCache: boolean
      /** Unfiltered / stepwise counts so empty state can explain itself */
      storedCount?: number
      inWindowCount?: number
    }
  | { type: 'videos:setFlags'; videoIds: string[]; flags: Partial<VideoFlags> }
  | { type: 'videos:setFlags:reply'; updated: number }
  /** Sent once when the dashboard opens. Rolls lastVisitAt → previousVisitAt. */
  | { type: 'visit:start' }
  | { type: 'visit:start:reply'; previousVisitAt?: number }
  /** Check a Data API key with one cheap call (1 unit). */
  | { type: 'apikey:test'; apiKey: string }
  | {
      type: 'apikey:test:reply'
      ok: boolean
      /** key = invalid/forbidden · quota = daily quota used up · network = fetch failed · http = other status */
      reason?: 'key' | 'quota' | 'network' | 'http'
      status?: number
    }
  /** Estimated Data API units for a refresh before it runs. */
  | { type: 'quota:estimate'; scope: 'force' | 'stale-only' | 'errors-only' | 'custom'; folderId?: string }
  | {
      type: 'quota:estimate:reply'
      /** Channels the run would touch */
      channels: number
      /** Estimated units (≈ 2 per channel + subscriber lookups) */
      units: number
      /** Units left today before the run */
      remaining: number
    }
  | { type: 'custom:list' }
  /** Every custom channel (folderIds always filled in) and every folder. */
  | { type: 'custom:list:reply'; channels: CustomChannel[]; folders: ChannelFolder[] }
  | { type: 'custom:add'; input: string; folderId: string }
  | { type: 'custom:add:reply'; channel: CustomChannel }
  /** Takes the channel out of one folder; it is dropped once no folder lists it. */
  | { type: 'custom:remove'; channelId: string; folderId: string }
  | { type: 'custom:remove:reply'; removed: boolean }
  | { type: 'custom:move'; channelId: string; fromId: string; toId: string }
  | { type: 'custom:folder:add'; name: string }
  | { type: 'custom:folder:rename'; folderId: string; name: string }
  /** Deletes the folder only — its channels move to the first remaining folder. */
  | { type: 'custom:folder:remove'; folderId: string }
  | { type: 'custom:folder:reply'; folderId: string }
  | { type: 'custom:fetch'; folderId: string }
  | { type: 'custom:progress'; completed: number; total: number; errors: number; currentChannel?: string }
  | { type: 'custom:complete'; updated: number; errors: number; quotaRemaining?: number }
  | { type: 'custom:error'; message: string }
  | {
      type: 'custom:query'
      folderId: string
      days: DayWindow
      hideShorts: boolean
      search?: string
      sort?: SortMode
      minViews?: number
      minVelocity?: number
      minDurationSec?: number
      maxDurationSec?: number
    }
  | {
      type: 'custom:query:reply'
      videos: VideoRow[]
      /** Channels in the folder */
      channelCount: number
      /** Stored videos from custom channels, before the day window */
      storedCount: number
    }
  | { type: 'thumbs:list' }
  | { type: 'thumbs:list:reply'; thumbs: SavedThumb[] }
  /** Save a cover by video link or id. The hints come from the page it was clicked on. */
  | { type: 'thumbs:save'; input: string; title?: string; imageUrl?: string }
  | { type: 'thumbs:save:reply'; thumb: SavedThumb; existed: boolean }
  | { type: 'thumbs:remove'; videoId: string }
  | { type: 'thumbs:remove:reply' }
  /** Re-read view counts (1 unit per 50 covers). staleOnly skips fresh ones. */
  | { type: 'thumbs:refresh'; staleOnly?: boolean }
  | { type: 'thumbs:refresh:reply'; error?: string }
  /** Broadcast: the saved list changed */
  | { type: 'thumbs:changed' }
  /** To a YouTube tab: result of a right-click save */
  | { type: 'thumbs:toast'; ok: boolean; text: string }
  | { type: 'locale:changed' }
  | { type: 'meta:get' }
  | { type: 'meta:get:reply'; meta: MetaInfo }
  | { type: 'settings:get' }
  | { type: 'settings:get:reply'; settings: AppSettings }
  | { type: 'settings:set'; settings: Partial<AppSettings> }
  | { type: 'settings:set:reply'; settings: AppSettings }
  | { type: 'ping' }
  | { type: 'pong'; version?: string }
  | { type: 'extract:start' }
  | { type: 'extract:progress'; progress: ScanProgress; batch?: Channel[] }
  | { type: 'extract:complete'; channels?: Channel[]; channelIds?: string[]; exhaustive?: boolean }
  | {
      type: 'extract:browse'
      body: Record<string, unknown>
      apiKey: string
      clientVersion: string
      visitorData?: string
    }
  | { type: 'extract:error'; message: string }
  | { type: 'extract:cancel' }

export function isMessage(value: unknown): value is ExtensionMessage {
  return Boolean(value && typeof value === 'object' && 'type' in (value as object))
}
