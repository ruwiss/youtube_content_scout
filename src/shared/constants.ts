import type { AppSettings, DayWindow } from './types'

export const APP_NAME = 'ContentScout'

export const URLS = {
  channelsFeed: 'https://www.youtube.com/feed/channels',
  youtubeOrigin: 'https://www.youtube.com',
  innertubeBrowse: 'https://www.youtube.com/youtubei/v1/browse',
  innertubePlayer: 'https://www.youtube.com/youtubei/v1/player',
} as const

/** YouTube web client public key (not a user Google Cloud key). */
export const INNERTUBE_API_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8'

/** Fallback WEB client version; live version is scraped when possible. */
export const INNERTUBE_CLIENT_VERSION = '2.20250320.01.00'

export const DAY_OPTIONS: DayWindow[] = [1, 3, 5, 7, 0]

/** 0 = never expire; dashboard always shows IndexedDB until the user hits Refresh. */
export const MIN_FEED_TTL_MS = 0

/** How far back a channel fetch collects. UI filter is independent. */
export const FETCH_WINDOW_DAYS = 14

export const DEFAULT_SETTINGS: AppSettings = {
  defaultDays: 3,
  hideShorts: true,
  /** Tuned for ~500–800 channels: high throughput, adaptive backoff on 429. */
  concurrency: 14,
  feedTtlMs: 0,
  channelScanTtlMs: 7 * 24 * 60 * 60 * 1000,
  /** Rising content first (views / hour) */
  sortMode: 'velocity',
  minViews: 5_000,
  minVelocity: 0,
  minDurationSec: 300,
  maxDurationSec: 3600,
  youtubeApiKey: '',
}

export const MIN_VIEWS_PRESETS = [0, 1_000, 5_000, 10_000, 50_000, 100_000] as const

/** Min duration presets (seconds): keep only videos at least this long. */
export const MIN_DURATION_PRESETS = [0, 300, 600] as const
/** Max duration presets (seconds): keep only videos at most this long. */
export const MAX_DURATION_PRESETS = [0, 3600, 7200] as const


export const CHECKPOINT_EVERY = 40
export const REQUEST_TIMEOUT_MS = 12_000
/** Healthy path — keep tight for 700+ channels. */
export const REQUEST_JITTER_MS = [30, 90] as const
/** After rate-limit, back off harder. */
export const BACKOFF_JITTER_MS = [400, 900] as const
export const MAX_PAGES_PER_CHANNEL = 12
export const VIDEO_GC_DAYS = 14
export const KEEPALIVE_PORT = 'yt-hot-subs-keepalive'
/**
 * Bumped whenever the content scanner changes. The service worker pings the
 * tab with this version and reloads the tab when the injected script is stale
 * (extension reloaded while the YouTube tab was already open).
 */
export const CONTENT_VERSION = '3'
/**
 * Scan results are written here by the content script before the SW is
 * notified, so a result survives the service worker being killed mid-scan.
 */
export const PENDING_SCAN_KEY = 'pendingScanResult'
export const MIN_CONCURRENCY = 3
export const MAX_CONCURRENCY = 18

export const STORAGE_KEYS = {
  settings: 'settings',
} as const
