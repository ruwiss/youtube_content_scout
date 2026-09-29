/** 0 = every stored video (no date filter) */
export type DayWindow = 0 | 1 | 3 | 5 | 7

export type FeedStatus = 'ok' | 'error' | 'pending'

/** bootstrap / force / stale / cache / only failed channels */
export type FetchMode =
  | 'cache-only'
  | 'stale-only'
  | 'bootstrap'
  | 'force'
  | 'errors-only'

export interface Channel {
  channelId: string
  name: string
  url: string
  avatarUrl?: string
  /** @handle when known — shown instead of a raw UC id */
  handle?: string
  extractedAt: number
  /** Included in video sync & listings when true (default true). */
  enabled: boolean
  feedFetchedAt?: number
  feedStatus?: FeedStatus
  feedError?: string
}

export interface Video {
  videoId: string
  channelId: string
  channelName: string
  title: string
  publishedAt: number
  viewCount: number
  thumbnailUrl: string
  isShort: boolean
  /** Duration in seconds when known */
  durationSeconds?: number
  fetchedAt: number
}

export type SortMode = 'velocity' | 'views' | 'newest'

export interface AppSettings {
  defaultDays: DayWindow
  hideShorts: boolean
  concurrency: number
  feedTtlMs: number
  channelScanTtlMs: number
  sortMode?: SortMode
  minViews?: number
  minVelocity?: number
  /** Hide videos shorter than this (seconds). 0 = off. Unknown duration stays. */
  minDurationSec?: number
  /** Hide videos longer than this (seconds). 0 = off. Unknown duration stays. */
  maxDurationSec?: number
  /** YouTube Data API v3 key. Empty disables video refresh. */
  youtubeApiKey?: string
}

export interface ScanProgress {
  found: number
  status: string
}

export interface FetchProgress {
  completed: number
  total: number
  errors: number
  mode: FetchMode
  currentChannel?: string
  /** Adaptive workers currently used */
  concurrency?: number
  quotaRemaining?: number
}

export interface MetaInfo {
  lastChannelScanAt?: number
  lastFullFeedSyncAt?: number
  lastPartialFeedSyncAt?: number
  channelCount: number
  enabledCount: number
  errorCount: number
  videoCount: number
  /** Units we recorded today against the default 10,000 cap. */
  quotaUsed?: number
  quotaRemaining?: number
}
