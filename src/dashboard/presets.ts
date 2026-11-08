import type { DayWindow, SortMode, VideoView } from '../shared/types'

/** Minimum views-per-hour presets. 0 = off. */
export const MIN_VELOCITY_PRESETS = [0, 100, 500, 1_000, 5_000] as const

export const VIDEO_VIEWS: VideoView[] = ['feed', 'saved', 'hidden']

export type ChannelSortMode = 'name' | 'lastUpload' | 'avgViews' | 'subscribers'
export const CHANNEL_SORTS: ChannelSortMode[] = ['name', 'lastUpload', 'avgViews', 'subscribers']

/** Videos rendered per page in the catalogue. */
export const PAGE_SIZE = 60

/** Every filter that shapes the Videos tab, in one object. */
export interface VideoFilters {
  days: DayWindow
  hideShorts: boolean
  sort: SortMode
  minViews: number
  minVelocity: number
  minDur: number
  maxDur: number
  tag: string
  view: VideoView
  hideWatched: boolean
  search: string
}

/** The filter state that hides nothing. Sort is a preference, not a filter. */
export const NEUTRAL_FILTERS = {
  days: 0 as DayWindow,
  hideShorts: false,
  minViews: 0,
  minVelocity: 0,
  minDur: 0,
  maxDur: 0,
  tag: '',
  view: 'feed' as VideoView,
  hideWatched: false,
  search: '',
}

/** How many filters currently differ from the neutral state. */
export function countActiveFilters(f: Omit<VideoFilters, 'sort'>): number {
  const n = NEUTRAL_FILTERS
  return [
    f.days !== n.days,
    f.hideShorts !== n.hideShorts,
    f.minViews !== n.minViews,
    f.minVelocity !== n.minVelocity,
    f.minDur !== n.minDur,
    f.maxDur !== n.maxDur,
    f.tag !== n.tag,
    f.view !== n.view,
    f.hideWatched !== n.hideWatched,
    f.search.trim() !== n.search,
  ].filter(Boolean).length
}
