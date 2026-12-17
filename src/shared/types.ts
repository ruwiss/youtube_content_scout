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
  /** From channels.list statistics; undefined when hidden or not fetched yet */
  subscriberCount?: number
  /** When subscriberCount was last read (ms) */
  subscribersFetchedAt?: number
  /** User-defined groups, e.g. ["Tech", "Gaming"]. Trimmed, case-preserved, deduped case-insensitively. */
  tags?: string[]
}

/** Computed by the service worker for channels:list — never stored. */
export interface ChannelStats {
  /** Newest stored upload (ms), undefined when no stored video */
  lastUploadAt?: number
  /** Mean viewCount of stored non-Short videos with known views */
  avgViews?: number
  /** Median viewCount of stored non-Short videos with known views */
  medianViews?: number
  /** Stored videos for this channel */
  storedVideoCount: number
}

export type ChannelRow = Channel & ChannelStats

/** A user-made group of custom channels, e.g. one per niche. */
export interface ChannelFolder {
  id: string
  name: string
  createdAt: number
}

/**
 * A channel the user added by hand in the Custom tab. Kept apart from the
 * subscription list so it never touches the subscription scan or toggles.
 */
export interface CustomChannel {
  /** UC… id, resolved when the channel was added */
  channelId: string
  /** Display name — the real YouTube title once a fetch has run */
  name: string
  /** @handle when the user gave one */
  handle?: string
  url: string
  addedAt: number
  /**
   * Folders this channel is listed in. Missing on rows saved before folders
   * existed — those read as belonging to the first folder.
   */
  folderIds?: string[]
  /** Last successful fetch (ms) */
  fetchedAt?: number
  feedStatus?: FeedStatus
  feedError?: string
  /** From channels.list statistics (additive); undefined when hidden or not fetched */
  subscriberCount?: number
  subscribersFetchedAt?: number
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
  /** When this video first entered the store (ms). Survives refreshes. */
  firstSeenAt?: number
  /** [sampledAt ms, viewCount] pairs, oldest first, one per refresh, capped (≈30). */
  viewHistory?: Array<[number, number]>
}

/** Per-video user marks, stored apart from video rows so refreshes never drop them. */
export interface VideoFlags {
  /** "Not interested" — excluded from the feed, listed in the Hidden view */
  hidden?: boolean
  /** Saved to the idea list (Saved view) */
  saved?: boolean
  /** Marked as watched — dimmed in the feed, optionally filtered out */
  watched?: boolean
}

/** Computed at query time by the service worker — never stored. */
export interface VideoMetrics {
  /** viewCount ÷ median views of the channel's stored non-Short videos. Undefined with < 3 samples or unknown views. */
  outlierScore?: number
  /** viewCount ÷ channel subscriberCount. Undefined when subscribers unknown/0. */
  subRatio?: number
  /** Real views/hour between the two newest viewHistory samples. Undefined with < 2 samples. */
  momentum?: number
  /** firstSeenAt is after the previous dashboard visit */
  isNew?: boolean
  flags?: VideoFlags
}

export type VideoRow = Video & VideoMetrics

/**
 * velocity = lifetime views/hour · views = total · newest = publish time ·
 * outlier = outlierScore · subRatio = views ÷ subscribers · momentum = views/hour between last two refreshes.
 * Videos missing the metric sort after those that have it.
 */
export type SortMode = 'velocity' | 'views' | 'newest' | 'outlier' | 'subRatio' | 'momentum'

/** A cover the user saved. The image itself is stored apart (db/thumb-images). */
export interface SavedThumb {
  videoId: string
  title: string
  channelName: string
  channelId?: string
  isShort: boolean
  savedAt: number
  publishedAt?: number
  /** Latest known view count, and when it was read */
  views?: number
  statsAt?: number
  /** First reading — shows how far the video went after it was saved */
  firstViews?: number
  firstStatsAt?: number
  /** Channel's typical views, frozen at save time. Undefined with too few uploads. */
  baselineViews?: number
  /** Set once the baseline was looked up, found or not */
  baselineAt?: number
  /** Subscribers at save time */
  subscribers?: number
  /** YouTube no longer returns the video (deleted or private) */
  gone?: boolean
}

export type ThumbSort = 'score' | 'views' | 'subRatio' | 'saved'

/** Which slice of the store a video query returns. */
export type VideoView = 'feed' | 'saved' | 'hidden'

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
