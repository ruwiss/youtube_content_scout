import type {
  AppSettings,
  Channel,
  DayWindow,
  FetchMode,
  FetchProgress,
  MetaInfo,
  ScanProgress,
  Video,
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
  | { type: 'channels:list:reply'; channels: Channel[] }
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
      sort?: import('./types').SortMode
      minViews?: number
      minVelocity?: number
      minDurationSec?: number
      maxDurationSec?: number
    }
  | {
      type: 'videos:query:reply'
      videos: Video[]
      meta: MetaInfo
      fromCache: boolean
      /** Unfiltered / stepwise counts so empty state can explain itself */
      storedCount?: number
      inWindowCount?: number
    }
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
