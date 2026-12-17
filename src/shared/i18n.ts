export type Locale = 'en' | 'tr'

export const DEFAULT_LOCALE: Locale = 'en'

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'tr'
}

export type Messages = {
  language: string
  navAria: string
  tabVideos: string
  tabChannels: string
  refresh: string
  refreshing: string
  scanSubs: string
  scanning: string
  enableAll: string
  disableAll: string
  syncEnabled: string
  cancel: string
  dayFilterAria: string
  all: string
  dayShort: (d: number) => string
  sortAria: string
  sortVelocity: string
  sortViews: string
  sortNewest: string
  sortVelocityTitle: string
  sortViewsTitle: string
  sortNewestTitle: string
  minViewsAria: string
  searchVideos: string
  shorts: string
  searchChannels: string
  errorsOnly: string
  enableVisible: string
  disableVisible: string
  syncedPrefix: string
  refreshHint: string
  errorsLabel: string
  errorsBanner: (n: number) => string
  retryErrors: (n: number) => string
  emptyNoSubsTitle: string
  emptyNoSubsBody: string
  scanSubscriptions: string
  emptyNoEnabledTitle: string
  emptyNoEnabledBody: string
  goToChannels: string
  emptyNoVideosTitle: string
  emptySyncing: string
  emptyHasStored: (stored: number, extra: string) => string
  emptyInWindow: (days: number, count: number) => string
  emptyNoneInDays: (days: number) => string
  emptyNoStored: string
  showAllStored: string
  listedChannels: (listed: number, enabled: number) => string
  disabledNotSynced: string
  emptyChannelsTitle: string
  emptyChannelsBody: string
  scan: string
  emptyNoResultsTitle: string
  emptyNoResultsBody: string
  channelEnabledAria: (name: string) => string
  openOnYoutube: string
  statusOff: string
  statusOk: string
  statusError: string
  statusPending: string
  colophon: string
  excludeOneTitle: string
  excludeBulkTitle: string
  excludeOneBody: string
  excludeBulkBody: string
  exclude: string
  excludeChannelTitle: string
  excludeChannelAria: (name: string) => string
  duration: string
  viewsPerHour: string
  confirmScanTitle: string
  confirmRefreshTitle: string
  confirmScanBody: string
  confirmRefreshBody: (n: number) => string
  confirmScan: string
  confirmRefresh: string
  dismiss: string
  indexVideos: (shown: number, stored: number, enabled: number) => string
  indexChannels: (listed: number, enabled: number) => string
  bannerRepairingDates: string
  bannerReadingDurations: (n: number) => string
  bannerRetryingErrors: string
  bannerStaleChannels: string
  bannerSync: string
  bannerProgress: (
    label: string,
    completed: number,
    total: number,
    concurrency?: number,
    channel?: string,
  ) => string
  bannerFromCache: string
  bannerDone: (errors: number, completed: number) => string
  bannerDatesUpdated: (n: number) => string
  bannerListReady: string
  bannerDurationsUpdated: (n: number) => string
  scanSaved: (n: number) => string
  allChannelsLabel: (n: number) => string
  visibleChannelsLabel: (n: number) => string
  durMinAria: string
  durMaxAria: string
  durMinLabel: (minutes: number) => string
  durMaxLabel: (hours: number) => string
  inactiveAria: string
  inactiveMonthsLabel: (months: number) => string
  disableInactive: string
  inactiveChannelsLabel: (n: number, months: number) => string
  inactiveNone: string
  exportActive: string
  importActive: string
  exportEmpty: string
  importConfirmTitle: string
  importConfirmBody: (enable: number, disable: number) => string
  importDone: (n: number) => string
  importInvalid: string
  openingPage: string
  tabOpenFailed: string
  youtubeConnectFailed: string
  done: string
  channelNotFound: string
  channelIdUnresolved: string
  noRecentVideos: string
  timeout: string
  noEnabledChannels: string
  deepRetry: (n: number) => string
  sequentialRetry: (n: number) => string
  notOnChannelsPage: string
  loadingChannels: string
  scanWaiting: string
  scanWaitingSeconds: (n: number) => string
  scanTimedOut: string
  scanNeedYoutube: string
  scrollingChannels: (n: number) => string
  scanPage: (found: number, total?: number) => string
  notSignedIn: string
  noChannelsFound: string
  channelsFound: (n: number) => string
  scanCancelled: string
  emptyResponse: string
  invalidChannelId: string
  youtubeChannel: string
  justNow: string
  minutesAgo: (n: number) => string
  hoursAgo: (n: number) => string
  daysAgo: (n: number) => string
  monthsAgo: (n: number) => string
  yearsAgo: (n: number) => string
  never: string
  viewsCount: (formatted: string) => string
  viewsZero: string
  velocityUnit: string
  velocityMillions: string
  velocityThousands: string
  apiKeyLabel: string
  apiKeyPlaceholder: string
  refreshNeedsKey: string
  quotaLabel: (remaining: number) => string
  quotaTitle: (used: number, remaining: number, cap: number) => string
  missingApiKey: string
  invalidApiKey: string
  quotaExceeded: string
  tabCustom: string
  labelPeriod: string
  labelSort: string
  labelMinViews: string
  labelDuration: string
  labelInactive: string
  customIndex: (channels: number, videos: number) => string
  customAddPlaceholder: string
  customAddButton: string
  customAddHint: string
  customRefresh: string
  customRefreshing: string
  customProgress: (completed: number, total: number, channel?: string) => string
  customDone: (updated: number, errors: number) => string
  customAdded: (name: string) => string
  customRemove: string
  customRemoveAria: (name: string) => string
  customChannelsLabel: string
  customEmptyTitle: string
  customEmptyBody: string
  customNoVideosTitle: string
  customNoVideosBody: (days: number, stored: number) => string
  customInvalidInput: string
  customUnresolved: string
  customDuplicate: string
  customEmptyList: string
  customNeedsKey: string
  tabSettings: string,
  settingsTitle: string,
  settingsClose: string,
  apiKeyShow: string,
  apiKeyHide: string,
  apiKeyHelp: string,
  apiKeyTest: string,
  apiKeyTesting: string,
  apiKeyTestEmpty: string,
  apiKeyTestOk: string,
  apiKeyTestKey: string,
  apiKeyTestQuota: string,
  apiKeyTestNetwork: string,
  apiKeyTestHttp: (status?: number) => string,
  settingsQuotaTitle: string,
  settingsQuotaLine: (used: number, remaining: number, cap: number) => string,
  settingsQuotaUnknown: string,
  settingsSetKey: string,
  labelVelocity: string,
  minVelocityAria: string,
  labelView: string,
  viewAria: string,
  viewFeed: string,
  viewSaved: string,
  viewHidden: string,
  hideWatched: string,
  labelTag: string,
  tagFilterAria: string,
  filtersActive: (n: number) => string,
  filtersReset: string,
  sortOutlier: string,
  sortSubRatio: string,
  sortMomentum: string,
  sortOutlierTitle: string,
  sortSubRatioTitle: string,
  sortMomentumTitle: string,
  metricOutlier: (n: number) => string,
  metricSubRatio: (pct: number) => string,
  metricMomentum: (rate: string) => string,
  outlierBadgeTitle: (n: number) => string,
  badgeNew: string,
  actionHide: string,
  actionUnhide: string,
  actionSave: string,
  actionUnsave: string,
  actionWatched: string,
  actionUnwatched: string,
  emptySavedTitle: string,
  emptySavedBody: string,
  emptyHiddenTitle: string,
  emptyHiddenBody: string,
  exportCsv: string,
  exportJson: string,
  showMore: (left: number) => string,
  quotaEstimate: (units: number, channels: number, remaining: number) => string,
  quotaEstimateOver: string,
  quotaEstimateLoading: string,
  confirmCustomTitle: string,
  confirmCustomBody: (n: number) => string,
  labelChannelSort: string,
  filtersButton: string,
  exportMenu: string,
  chipMinViews: (label: string) => string,
  chipNoShorts: string,
  chipTag: (tag: string) => string,
  chipRemoveAria: (label: string) => string,
  bulkActions: string,
  retryShort: string,
  quotaShort: (remaining: number) => string,
  channelSortAria: string,
  channelSortName: string,
  channelSortLastUpload: string,
  channelSortAvgViews: string,
  channelSortSubscribers: string,
  channelLastUpload: (rel: string) => string,
  channelNoUploads: string,
  channelAvgViews: (avg: string, median: string) => string,
  channelSubs: (n: string) => string,
  tagsAria: (name: string) => string,
  tagAddPlaceholder: string,
  tagAddAria: (name: string) => string,
  tagRemoveAria: (tag: string, name: string) => string,
  tagVisible: string,
  tagBulkPlaceholder: string,
  tagBulkApply: (n: number) => string,
  tagBulkDone: (n: number, tag: string) => string,
  folderDefaultName: string
  foldersAria: string
  folderNew: string
  folderMenu: string
  folderRename: string
  folderDelete: string
  folderNamePlaceholder: string
  folderCreate: string
  folderSave: string
  folderNotFound: string
  folderNameEmpty: string
  folderNameTaken: string
  folderLast: string
  folderDeleteTitle: (name: string) => string
  folderDeleteBody: (target: string) => string
  folderMoveAria: (name: string) => string
  folderMoveTo: (folder: string) => string
  folderMoved: (name: string, folder: string) => string
  tabThumbs: string
  thumbSave: string
  thumbSaved: string
  thumbAlreadySaved: string
  thumbReloadPage: string
  thumbInvalidInput: string
  thumbDownloadFailed: string
  thumbInputPlaceholder: string
  thumbAddButton: string
  thumbHint: string
  thumbIndex: (n: number) => string
  thumbRefresh: string
  thumbSearch: string
  thumbSortScore: string
  thumbSortScoreTitle: string
  thumbSortSaved: string
  thumbScoreTitle: (score: string, baseline: string) => string
  thumbNoScore: string
  thumbNoScoreTitle: string
  thumbEarly: string
  thumbEarlyTitle: string
  thumbGone: string
  thumbGained: (n: string) => string
  thumbSavedAgo: (rel: string) => string
  thumbStatsAgo: (rel: string) => string
  thumbCopyUrl: string
  thumbUrlCopied: string
  thumbDownload: string
  thumbRemove: string
  thumbRemoveTitle: string
  thumbRemoveBody: string
  thumbEmptyTitle: string
  thumbEmptyBody: string
  thumbNeedsKey: string
}

const en: Messages = {
  language: 'Language',
  navAria: 'Section',
  tabVideos: 'Videos',
  tabChannels: 'Channels',
  refresh: 'Refresh videos',
  refreshing: 'Refreshing…',
  scanSubs: 'Scan subscriptions',
  scanning: 'Scanning…',
  enableAll: 'Enable all',
  disableAll: 'Disable all',
  syncEnabled: 'Sync enabled',
  cancel: 'Cancel',
  dayFilterAria: 'Day filter',
  all: 'All',
  dayShort: (d) => `${d}d`,
  sortAria: 'Sort',
  sortVelocity: 'Pace',
  sortViews: 'Views',
  sortNewest: 'New',
  sortVelocityTitle: 'Views per hour — videos that are taking off',
  sortViewsTitle: 'Total views',
  sortNewestTitle: 'Newest first',
  minViewsAria: 'Minimum views',
  searchVideos: 'Search videos or channels…',
  shorts: 'Shorts',
  searchChannels: 'Search name or @handle…',
  errorsOnly: 'Errors only',
  enableVisible: 'Enable visible',
  disableVisible: 'Disable visible',
  syncedPrefix: 'Synced',
  refreshHint: 'Updates when you refresh videos',
  errorsLabel: 'Errors',
  errorsBanner: (n) =>
    `${n} channels failed — retry those, or scan subscriptions again`,
  retryErrors: (n) => `Retry errors (${n})`,
  emptyNoSubsTitle: 'No subscriptions yet',
  emptyNoSubsBody:
    'Sign in on YouTube, scan subscriptions, then turn off channels you do not want. You can also uncheck a channel from a video card.',
  scanSubscriptions: 'Scan subscriptions',
  emptyNoEnabledTitle: 'No enabled channels',
  emptyNoEnabledBody: 'Mark the channels you want to sync on the Channels tab.',
  goToChannels: 'Go to channels',
  emptyNoVideosTitle: 'No videos for this filter',
  emptySyncing: 'Sync is still running…',
  emptyHasStored: (stored, extra) => `${stored} videos stored${extra}. Choose All, or refresh videos.`,
  emptyInWindow: (days, count) => `, ${count} from the last ${days}d`,
  emptyNoneInDays: (days) => `, none from the last ${days} days`,
  emptyNoStored: 'Nothing stored yet. Refresh videos to pull from your channels.',
  showAllStored: 'Show all stored',
  listedChannels: (listed, enabled) => `Listed ${listed} · enabled ${enabled}`,
  disabledNotSynced: 'Disabled channels are not synced and stay out of the catalogue',
  emptyChannelsTitle: 'Channel list is empty',
  emptyChannelsBody: 'Scan subscriptions first. Scan again if handles look wrong.',
  scan: 'Scan',
  emptyNoResultsTitle: 'No matches',
  emptyNoResultsBody: 'Relax the search or the errors-only filter.',
  channelEnabledAria: (name) => `${name} enabled`,
  openOnYoutube: 'Open on YouTube',
  statusOff: 'off',
  statusOk: 'ok',
  statusError: 'error',
  statusPending: 'pending',
  colophon: 'local index · no api key · youtube.com only',
  excludeOneTitle: 'Exclude this channel?',
  excludeBulkTitle: 'Exclude these channels?',
  excludeOneBody: ' will leave the catalogue and sync. You can turn it back on from Channels.',
  excludeBulkBody: ' will be turned off. Their videos disappear from the list and will not sync.',
  exclude: 'Exclude',
  excludeChannelTitle: 'Remove this channel from the list and from sync',
  excludeChannelAria: (name) => `Disable ${name}`,
  duration: 'Duration',
  viewsPerHour: 'Views per hour',
  confirmScanTitle: 'Scan subscriptions?',
  confirmRefreshTitle: 'Refresh videos?',
  confirmScanBody:
    'YouTube will open the subscriptions page and the channel list will be collected again. Enabled and disabled choices stay as they are.',
  confirmRefreshBody: (n) => `Videos from ${n} enabled channels will be fetched again.`,
  confirmScan: 'Scan',
  confirmRefresh: 'Refresh',
  dismiss: 'Not now',
  indexVideos: (shown, stored, enabled) =>
    `${shown} videos${stored > shown ? ` / ${stored}` : ''} · ${enabled} enabled channels`,
  indexChannels: (listed, enabled) => `${listed} channels · ${enabled} on`,
  bannerRepairingDates: 'Fixing publish dates…',
  bannerReadingDurations: (n) => `Reading durations… (${n})`,
  bannerRetryingErrors: 'Retrying errors',
  bannerStaleChannels: 'Stale channels',
  bannerSync: 'Sync',
  bannerProgress: (label, completed, total, concurrency, channel) =>
    `${label}… ${completed}/${total}` +
    (concurrency ? ` · ×${concurrency}` : '') +
    (channel ? ` · ${channel}` : ''),
  bannerFromCache: 'Showing the stored list',
  bannerDone: (errors, completed) =>
    `Done · ${errors ? `${errors} errors · ` : ''}${completed} processed`,
  bannerDatesUpdated: (n) => `Updated publish dates on ${n} videos`,
  bannerListReady: 'Stored list is ready',
  bannerDurationsUpdated: (n) => `Wrote duration on ${n} videos`,
  scanSaved: (n) => `${n} channels saved`,
  allChannelsLabel: (n) => `all channels (${n})`,
  visibleChannelsLabel: (n) => `${n} visible channels`,
  durMinAria: 'Minimum duration',
  durMaxAria: 'Maximum duration',
  durMinLabel: (minutes) => `${minutes}m+`,
  durMaxLabel: (hours) => `≤${hours}h`,
  inactiveAria: 'Inactivity threshold',
  inactiveMonthsLabel: (months) => `${months} mo`,
  disableInactive: 'Disable inactive',
  inactiveChannelsLabel: (n, months) => `${n} channels silent for ${months}+ months`,
  inactiveNone: 'No inactive channels found',
  exportActive: 'Export active',
  importActive: 'Import',
  exportEmpty: 'No enabled channels to export',
  importConfirmTitle: 'Import channel backup?',
  importConfirmBody: (enable, disable) =>
    `To match the backup, ${enable} channels will be turned on and ${disable} turned off.`,
  importDone: (n) => `Imported — ${n} channels turned on`,
  importInvalid: 'Not a valid ContentScout channel backup',
  openingPage: 'Opening page…',
  tabOpenFailed: 'Could not open a tab',
  youtubeConnectFailed: 'Could not reach the YouTube page. Reload it and try again.',
  done: 'Done',
  channelNotFound: 'Channel not found',
  channelIdUnresolved: 'Could not resolve the channel id',
  noRecentVideos: 'No videos in the last 14 days',
  timeout: 'Timed out',
  noEnabledChannels: 'No enabled channels. Turn at least one on from the Channels tab.',
  deepRetry: (n) => `Deep retry (${n})`,
  sequentialRetry: (n) => `Sequential deep retry (${n})`,
  notOnChannelsPage: 'You are not on the subscriptions page (/feed/channels).',
  loadingChannels: 'Loading channels…',
  scanWaiting: 'Request sent. Waiting up to 12s…',
  scanWaitingSeconds: (n) => `Waiting for YouTube… ${n}s`,
  scanTimedOut: 'YouTube did not answer. Open youtube.com while signed in, then scan again.',
  scanNeedYoutube: 'Open youtube.com/feed/channels while signed in, leave that tab open, then scan. No new tab will be opened.',
  scrollingChannels: (n) => `Scrolling… ${n} channels`,
  scanPage: (found, total) =>
    total && total > found ? `Loading channels… ${found}/${total}` : `Loading channels… ${found}`,
  notSignedIn: 'You do not appear to be signed in on YouTube. Sign in and try again.',
  noChannelsFound: 'No channels found. Reload the page and try again.',
  channelsFound: (n) => `${n} channels found`,
  scanCancelled: 'Scan cancelled.',
  emptyResponse: 'Empty response',
  invalidChannelId: 'Invalid channel id',
  youtubeChannel: 'YouTube channel',
  justNow: 'just now',
  minutesAgo: (n) => `${n} min ago`,
  hoursAgo: (n) => `${n}h ago`,
  daysAgo: (n) => `${n}d ago`,
  monthsAgo: (n) => `${n} mo ago`,
  yearsAgo: (n) => `${n}y ago`,
  never: 'never',
  viewsCount: (formatted) => `${formatted} views`,
  viewsZero: '0 views',
  velocityUnit: '/h',
  velocityMillions: 'M',
  velocityThousands: 'K',
  apiKeyLabel: 'YouTube API key',
  apiKeyPlaceholder: 'API key',
  refreshNeedsKey: 'Add an API key in Settings to refresh videos',
  quotaLabel: (remaining) => `${remaining.toLocaleString('en')} left`,
  quotaTitle: (used, remaining, cap) =>
    `${remaining.toLocaleString('en')} of ${cap.toLocaleString('en')} left today. We counted ${used.toLocaleString('en')} units from our calls. Resets at midnight Pacific. This is not Google's live meter.`,
  missingApiKey: 'YouTube API key is missing. Paste it in the header, then refresh.',
  invalidApiKey: 'YouTube rejected the API key.',
  quotaExceeded: 'Daily YouTube Data API quota is used up. It resets at midnight Pacific.',
  tabCustom: 'Custom',
  labelPeriod: 'Period',
  labelSort: 'Sort by',
  labelMinViews: 'Min views',
  labelDuration: 'Length',
  labelInactive: 'Inactive for',
  customIndex: (channels, videos) =>
    `${channels} ${channels === 1 ? 'channel' : 'channels'} · ${videos} ${videos === 1 ? 'video' : 'videos'}`,
  customAddPlaceholder: 'Channel link, @handle or UC… id',
  customAddButton: 'Add channel',
  customAddHint:
    'Channels are added to the open folder. Refresh reads that folder\'s last 14 days; the period filter narrows it.',
  customRefresh: 'Refresh folder',
  customRefreshing: 'Refreshing…',
  customProgress: (completed, total, channel) =>
    `Custom channels ${completed}/${total}${channel ? ` · ${channel}` : ''}`,
  customDone: (updated, errors) =>
    errors ? `Custom channels updated: ${updated}. Failed: ${errors}.` : `Custom channels updated: ${updated}.`,
  customAdded: (name) => `Added ${name}. Refresh to load its videos.`,
  customRemove: 'Remove',
  customRemoveAria: (name) => `Remove ${name} from this folder`,
  customChannelsLabel: 'Your channels',
  customEmptyTitle: 'This folder is empty',
  customEmptyBody: 'Paste a YouTube channel link, an @handle or a UC… id above. Those channels are tracked here only.',
  customNoVideosTitle: 'Nothing in this window',
  customNoVideosBody: (days, stored) => {
    if (stored <= 0) return 'No videos stored yet. Refresh custom channels to load them.'
    return days > 0
      ? `Your custom channels have ${stored} stored videos, none in the last ${days} days. Widen the period or refresh.`
      : `Your custom channels have ${stored} stored videos, but none match these filters.`
  },
  customInvalidInput: 'That does not look like a YouTube channel link, @handle or UC… id.',
  customUnresolved: 'Could not find that channel on YouTube.',
  customDuplicate: 'That channel is already in this folder.',
  customEmptyList: 'Add a channel first.',
  customNeedsKey: 'Add an API key in Settings to refresh custom channels',
  tabSettings: 'Settings',
  settingsTitle: 'Settings',
  settingsClose: 'Close',
  apiKeyShow: 'Show',
  apiKeyHide: 'Hide',
  apiKeyHelp: 'The key stays in this browser and is only sent to the YouTube Data API.',
  apiKeyTest: 'Test key',
  apiKeyTesting: 'Testing…',
  apiKeyTestEmpty: 'Enter a key first.',
  apiKeyTestOk: 'The key works.',
  apiKeyTestKey: 'YouTube rejected this key. Check it and make sure YouTube Data API v3 is enabled.',
  apiKeyTestQuota: 'The key is valid, but today\'s quota is used up.',
  apiKeyTestNetwork: 'Could not reach YouTube. Check your connection.',
  apiKeyTestHttp: (s) => `YouTube answered with an unexpected error${s ? ` (HTTP ${s})` : ''}.`,
  settingsQuotaTitle: 'Today\'s quota',
  settingsQuotaLine: (u, r, c) => `${u.toLocaleString('en-US')} used · ${r.toLocaleString('en-US')} left of ${c.toLocaleString('en-US')} units`,
  settingsQuotaUnknown: 'No usage recorded yet.',
  settingsSetKey: 'Set API key',
  labelVelocity: 'Velocity',
  minVelocityAria: 'Minimum views per hour',
  labelView: 'View',
  viewAria: 'Video list view',
  viewFeed: 'Feed',
  viewSaved: 'Saved',
  viewHidden: 'Hidden',
  hideWatched: 'Hide watched',
  labelTag: 'Tag',
  tagFilterAria: 'Filter by channel tag',
  filtersActive: (n) => `${n} ${n === 1 ? 'filter' : 'filters'} active`,
  filtersReset: 'Reset',
  sortOutlier: 'Outlier',
  sortSubRatio: 'Sub ratio',
  sortMomentum: 'Momentum',
  sortOutlierTitle: 'Views compared with the channel\'s median video — finds breakout hits',
  sortSubRatioTitle: 'Views as a share of the channel\'s subscribers',
  sortMomentumTitle: 'Views per hour between the last two refreshes — what is rising right now',
  metricOutlier: (n) => `${n.toFixed(1)}× avg`,
  metricSubRatio: (p) => `${p >= 10 ? Math.round(p) : p.toFixed(1)}% of subs`,
  metricMomentum: (r) => `${r} now`,
  outlierBadgeTitle: (n) => `${n.toFixed(1)}× this channel\'s typical video`,
  badgeNew: 'New',
  actionHide: 'Not interested',
  actionUnhide: 'Unhide',
  actionSave: 'Save',
  actionUnsave: 'Remove from saved',
  actionWatched: 'Mark as watched',
  actionUnwatched: 'Mark as not watched',
  emptySavedTitle: 'Nothing saved yet',
  emptySavedBody: 'Use the bookmark on a video to keep it here for later.',
  emptyHiddenTitle: 'No hidden videos',
  emptyHiddenBody: 'Videos you mark as not interested show up here.',
  exportCsv: 'Export CSV',
  exportJson: 'Export JSON',
  showMore: (n) => `Show more (${n} left)`,
  quotaEstimate: (u, c, r) => `≈${u.toLocaleString('en-US')} units · ${c.toLocaleString('en-US')} channels · ${r.toLocaleString('en-US')} left today`,
  quotaEstimateOver: 'Not enough quota left today — the refresh will stop early.',
  quotaEstimateLoading: 'Estimating quota…',
  confirmCustomTitle: 'Refresh this folder?',
  confirmCustomBody: (n) => `Fetches recent uploads for ${n} custom ${n === 1 ? 'channel' : 'channels'} through the YouTube Data API.`,
  labelChannelSort: 'Sort',
  filtersButton: 'Filters',
  exportMenu: 'Export',
  chipMinViews: (label) => `${label} views`,
  chipNoShorts: 'No Shorts',
  chipTag: (tag) => `Tag: ${tag}`,
  chipRemoveAria: (label) => `Remove filter: ${label}`,
  bulkActions: 'Bulk actions',
  retryShort: 'Retry',
  quotaShort: (remaining) => `${remaining.toLocaleString('en')} quota left`,
  channelSortAria: 'Sort channels',
  channelSortName: 'Name',
  channelSortLastUpload: 'Last upload',
  channelSortAvgViews: 'Avg views',
  channelSortSubscribers: 'Subscribers',
  channelLastUpload: (r) => `Last upload ${r}`,
  channelNoUploads: 'No stored videos',
  channelAvgViews: (a, m) => `avg ${a} · median ${m}`,
  channelSubs: (n) => `${n} subs`,
  tagsAria: (n) => `Tags of ${n}`,
  tagAddPlaceholder: '+ tag',
  tagAddAria: (n) => `Add a tag to ${n}`,
  tagRemoveAria: (tag, n) => `Remove tag ${tag} from ${n}`,
  tagVisible: 'Tag visible channels…',
  tagBulkPlaceholder: 'Tag name',
  tagBulkApply: (n) => `Tag ${n} ${n === 1 ? 'channel' : 'channels'}`,
  tagBulkDone: (n, tag) => `Tagged ${n} ${n === 1 ? 'channel' : 'channels'} with “${tag}”.`,
  folderDefaultName: 'General',
  foldersAria: 'Channel folders',
  folderNew: '+ New folder',
  folderMenu: 'Folder',
  folderRename: 'Rename folder',
  folderDelete: 'Delete folder',
  folderNamePlaceholder: 'Folder name, e.g. AI',
  folderCreate: 'Create',
  folderSave: 'Save',
  folderNotFound: 'That folder no longer exists.',
  folderNameEmpty: 'Enter a folder name.',
  folderNameTaken: 'You already have a folder with that name.',
  folderLast: 'The last folder cannot be deleted.',
  folderDeleteTitle: (name) => `Delete the folder “${name}”?`,
  folderDeleteBody: (target) =>
    `No channels are deleted. Those listed only in this folder move to “${target}”.`,
  folderMoveAria: (name) => `Move ${name} to another folder`,
  folderMoveTo: (folder) => `Move to “${folder}”`,
  folderMoved: (name, folder) => `Moved ${name} to “${folder}”.`,
  tabThumbs: 'Thumbnails',
  thumbSave: 'Save thumbnail',
  thumbSaved: 'Thumbnail saved',
  thumbAlreadySaved: 'Thumbnail already saved',
  thumbReloadPage: 'ContentScout was updated. Reload this page to save thumbnails.',
  thumbInvalidInput: 'That does not look like a YouTube video link.',
  thumbDownloadFailed: 'Could not download this video\'s thumbnail.',
  thumbInputPlaceholder: 'YouTube video link',
  thumbAddButton: 'Save thumbnail',
  thumbHint:
    'On YouTube, hover a video and click the button in its top-left corner, or right-click it and choose “Save thumbnail”. The score is the video\'s views divided by what the channel\'s videos usually got when you saved it.',
  thumbIndex: (n) => `${n} saved ${n === 1 ? 'thumbnail' : 'thumbnails'}`,
  thumbRefresh: 'Update views',
  thumbSearch: 'Search title or channel…',
  thumbSortScore: 'Score',
  thumbSortScoreTitle: 'Views compared with the channel\'s typical video — fair across big and small channels',
  thumbSortSaved: 'Last saved',
  thumbScoreTitle: (score, baseline) =>
    `${score}× this channel's typical video (${baseline} views when saved)`,
  thumbNoScore: 'No score',
  thumbNoScoreTitle: 'No view data yet, or the channel has too few videos to compare with',
  thumbEarly: 'early',
  thumbEarlyTitle: 'The video was under a week old at the last update, so the score is still moving',
  thumbGone: 'Video no longer available',
  thumbGained: (n) => `+${n} since first reading`,
  thumbSavedAgo: (rel) => `Saved ${rel}`,
  thumbStatsAgo: (rel) => `Views read ${rel}`,
  thumbCopyUrl: 'Copy video link',
  thumbUrlCopied: 'Video link copied',
  thumbDownload: 'Download image',
  thumbRemove: 'Delete',
  thumbRemoveTitle: 'Delete this thumbnail?',
  thumbRemoveBody: ' — the saved image and its figures will be deleted.',
  thumbEmptyTitle: 'No saved thumbnails yet',
  thumbEmptyBody: 'Save one from YouTube, from a video card here, or by pasting a link above.',
  thumbNeedsKey: 'Add an API key in Settings to get views and scores',
}

const tr: Messages = {
  language: 'Dil',
  navAria: 'Bölüm',
  tabVideos: 'Videolar',
  tabChannels: 'Kanallar',
  refresh: 'Videoları Tazele',
  refreshing: 'Tazeleniyor…',
  scanSubs: 'Abonelik tara',
  scanning: 'Taranıyor…',
  enableAll: 'Tümünü aç',
  disableAll: 'Tümünü kapat',
  syncEnabled: 'Aktifleri senkronla',
  cancel: 'İptal',
  dayFilterAria: 'Gün filtresi',
  all: 'Tümü',
  dayShort: (d) => `${d}g`,
  sortAria: 'Sıralama',
  sortVelocity: 'Hız',
  sortViews: 'İzlenme',
  sortNewest: 'Yeni',
  sortVelocityTitle: 'İzlenme / saat — tutmaya başlayanlar',
  sortViewsTitle: 'Toplam izlenme',
  sortNewestTitle: 'En yeni önce',
  minViewsAria: 'Min izlenme',
  searchVideos: 'Video veya kanal ara…',
  shorts: 'Shorts',
  searchChannels: 'Kanal adı veya @handle ara…',
  errorsOnly: 'Sadece hatalar',
  enableVisible: 'Görünenleri aç',
  disableVisible: 'Görünenleri kapat',
  syncedPrefix: 'Senkron',
  refreshHint: 'Videoları Tazele deyince güncellenir',
  errorsLabel: 'Hata',
  errorsBanner: (n) =>
    `${n} kanalda hata — yeniden dene veya abonelik taramasını tekrarla`,
  retryErrors: (n) => `Hataları yeniden dene (${n})`,
  emptyNoSubsTitle: 'Henüz abonelik yok',
  emptyNoSubsBody:
    'YouTube’da giriş yap → abonelikleri tara → Kanallar’dan istemediklerini kapat. Videoda hover ile ✓ kutusunu boşaltarak da kanalı listeden çıkarabilirsin.',
  scanSubscriptions: 'Abonelikleri tara',
  emptyNoEnabledTitle: 'Aktif kanal seçilmedi',
  emptyNoEnabledBody: 'Kanallar sekmesinden senkronlamak istediğin kanalları işaretle.',
  goToChannels: 'Kanallara git',
  emptyNoVideosTitle: 'Bu filtrede video yok',
  emptySyncing: 'Senkron sürüyor…',
  emptyHasStored: (stored, extra) =>
    `${stored} kayıtlı video var${extra}. “Tümü” ile kayıtlı listeyi aç veya Videoları Tazele.`,
  emptyInWindow: (days, count) => `, ${days}g içinde ${count}`,
  emptyNoneInDays: (days) => `, hiçbiri son ${days} güne uymuyor`,
  emptyNoStored: 'Kayıtlı video yok. Videoları Tazele ile kanallardan çek.',
  showAllStored: 'Tüm kayıtları göster',
  listedChannels: (listed, enabled) => `Listelenen ${listed} · açık ${enabled}`,
  disabledNotSynced: 'Kapalı kanallar senkronlanmaz ve videolarda görünmez',
  emptyChannelsTitle: 'Kanal listesi boş',
  emptyChannelsBody: 'Önce abonelik taraması yap. Handle hataları için taramayı yenile.',
  scan: 'Tara',
  emptyNoResultsTitle: 'Sonuç yok',
  emptyNoResultsBody: 'Arama / “Sadece hatalar” filtresini gevşet.',
  channelEnabledAria: (name) => `${name} aktif`,
  openOnYoutube: 'YouTube’da aç',
  statusOff: 'kapalı',
  statusOk: 'ok',
  statusError: 'hata',
  statusPending: 'bekliyor',
  colophon: 'yerel indeks · api key yok · yalnızca youtube.com',
  excludeOneTitle: 'Bu kanalı hariç tutmak istediğine emin misin?',
  excludeBulkTitle: 'Bu kanalları hariç tutmak istediğine emin misin?',
  excludeOneBody: ' listeden ve senkrondan çıkarılacak. İstediğin zaman Kanallar sekmesinden tekrar açabilirsin.',
  excludeBulkBody: ' kapatılacak; videoları listede görünmez ve senkronlanmaz.',
  exclude: 'Hariç tut',
  excludeChannelTitle: 'Bu kanalı listeden ve senkrondan çıkar',
  excludeChannelAria: (name) => `${name} kanalını kapat`,
  duration: 'Süre',
  viewsPerHour: 'İzlenme / saat',
  confirmScanTitle: 'Abonelikleri taramak istediğine emin misin?',
  confirmRefreshTitle: 'Videoları tazelemek istediğine emin misin?',
  confirmScanBody:
    'YouTube abonelik sayfası açılacak ve kanal listesi yeniden toplanacak. Açık/kapalı tercihlerin korunur.',
  confirmRefreshBody: (n) => `${n} aktif kanalın videoları yeniden çekilecek.`,
  confirmScan: 'Tara',
  confirmRefresh: 'Tazele',
  dismiss: 'Vazgeç',
  indexVideos: (shown, stored, enabled) =>
    `${shown} video${stored > shown ? ` / ${stored}` : ''} · ${enabled} aktif kanal`,
  indexChannels: (listed, enabled) => `${listed} kanal · ${enabled} açık`,
  bannerRepairingDates: 'Yayın tarihleri düzeltiliyor…',
  bannerReadingDurations: (n) => `Süreler okunuyor… (${n})`,
  bannerRetryingErrors: 'Hatalar yeniden deneniyor',
  bannerStaleChannels: 'Bayat kanallar',
  bannerSync: 'Senkron',
  bannerProgress: (label, completed, total, concurrency, channel) =>
    `${label}… ${completed}/${total}` +
    (concurrency ? ` · ×${concurrency}` : '') +
    (channel ? ` · ${channel}` : ''),
  bannerFromCache: 'Kayıtlı liste gösteriliyor',
  bannerDone: (errors, completed) =>
    `Tamam · ${errors ? `${errors} hata · ` : ''}${completed} işlendi`,
  bannerDatesUpdated: (n) => `${n} videonun yayın tarihi güncellendi`,
  bannerListReady: 'Kayıtlı liste hazır',
  bannerDurationsUpdated: (n) => `${n} videonun süresi yazıldı`,
  scanSaved: (n) => `${n} kanal kaydedildi`,
  allChannelsLabel: (n) => `tüm kanallar (${n})`,
  visibleChannelsLabel: (n) => `görünen ${n} kanal`,
  durMinAria: 'Min süre',
  durMaxAria: 'Max süre',
  durMinLabel: (minutes) => `${minutes}dk+`,
  durMaxLabel: (hours) => `≤${hours}sa`,
  inactiveAria: 'Hareketsizlik eşiği',
  inactiveMonthsLabel: (months) => `${months} ay`,
  disableInactive: 'Hareketsizleri kapat',
  inactiveChannelsLabel: (n, months) => `${months}+ aydır videosuz ${n} kanal`,
  inactiveNone: 'Hareketsiz kanal bulunamadı',
  exportActive: 'Aktifleri indir',
  importActive: 'İçe aktar',
  exportEmpty: 'İndirilecek aktif kanal yok',
  importConfirmTitle: 'Kanal yedeği içe aktarılsın mı?',
  importConfirmBody: (enable, disable) =>
    `Yedeğe göre ${enable} kanal açılacak, ${disable} kanal kapatılacak.`,
  importDone: (n) => `İçe aktarıldı — ${n} kanal açıldı`,
  importInvalid: 'Geçerli bir ContentScout kanal yedeği değil',
  openingPage: 'Sayfa açılıyor…',
  tabOpenFailed: 'Sekme açılamadı',
  youtubeConnectFailed: 'YouTube sayfasına bağlanılamadı. Sayfayı yenileyip tekrar deneyin.',
  done: 'Tamam',
  channelNotFound: 'Kanal bulunamadı',
  channelIdUnresolved: 'Kanal kimliği çözülemedi',
  noRecentVideos: 'Son 14 günde video yok',
  timeout: 'Zaman aşımı',
  noEnabledChannels: 'Aktif kanal yok. Kanallar sekmesinden en az bir kanal seç.',
  deepRetry: (n) => `Derin yeniden deneme (${n})`,
  sequentialRetry: (n) => `Sıralı derin deneme (${n})`,
  notOnChannelsPage: 'Abonelik listesi sayfasında değilsiniz (/feed/channels).',
  loadingChannels: 'Kanallar yükleniyor…',
  scanWaiting: 'İstek gitti. En fazla 12 sn…',
  scanWaitingSeconds: (n) => `YouTube cevabı… ${n} sn`,
  scanTimedOut: 'YouTube cevap vermedi. Giriş yapılı youtube.com açıkken tekrar tara.',
  scanNeedYoutube: 'youtube.com/feed/channels sekmesini açık bırak, giriş yapılı olsun, sonra tara. Yeni sekme açılmaz.',
  scrollingChannels: (n) => `Kaydırılıyor… ${n} kanal`,
  scanPage: (found, total) =>
    total && total > found ? `Kanallar yükleniyor… ${found}/${total}` : `Kanallar yükleniyor… ${found}`,
  notSignedIn: 'YouTube’da giriş yapılmamış görünüyor. Giriş yapıp tekrar deneyin.',
  noChannelsFound: 'Hiç kanal bulunamadı. Sayfayı yenileyip tekrar deneyin.',
  channelsFound: (n) => `${n} kanal bulundu`,
  scanCancelled: 'Tarama iptal edildi.',
  emptyResponse: 'Boş yanıt',
  invalidChannelId: 'Geçersiz kanal kimliği',
  youtubeChannel: 'YouTube kanalı',
  justNow: 'az önce',
  minutesAgo: (n) => `${n} dk önce`,
  hoursAgo: (n) => `${n} sa önce`,
  daysAgo: (n) => `${n} gün önce`,
  monthsAgo: (n) => `${n} ay önce`,
  yearsAgo: (n) => `${n} yıl önce`,
  never: 'henüz yok',
  viewsCount: (formatted) => `${formatted} görüntüleme`,
  viewsZero: '0 görüntüleme',
  velocityUnit: '/sa',
  velocityMillions: 'Mn',
  velocityThousands: 'B',
  apiKeyLabel: 'YouTube API anahtarı',
  apiKeyPlaceholder: 'API anahtarı',
  refreshNeedsKey: 'Videoları tazelemek için Ayarlar\'dan API anahtarı ekle',
  quotaLabel: (remaining) => `${remaining.toLocaleString('tr')} kaldı`,
  quotaTitle: (used, remaining, cap) =>
    `Bugün ${cap.toLocaleString('tr')} birimden ${remaining.toLocaleString('tr')} kaldı. Bizim sayacımız ${used.toLocaleString('tr')} birim harcadı. Pasifik gece yarısı sıfırlanır. Google'ın canlı sayacı değil.`,
  missingApiKey: 'YouTube API anahtarı yok. Üstteki alana yapıştır, sonra tazele.',
  invalidApiKey: 'YouTube API anahtarını reddetti.',
  quotaExceeded: 'Günlük YouTube Data API kotası doldu. Pasifik gece yarısı sıfırlanır.',
  tabCustom: 'Özel',
  labelPeriod: 'Dönem',
  labelSort: 'Sırala',
  labelMinViews: 'En az izlenme',
  labelDuration: 'Süre',
  labelInactive: 'Hareketsiz',
  customIndex: (channels, videos) =>
    `${channels} kanal · ${videos} video`,
  customAddPlaceholder: 'Kanal linki, @kullanıcıadı veya UC… id',
  customAddButton: 'Kanal ekle',
  customAddHint:
    'Kanallar açık olan klasöre eklenir. Yenileme bu klasörün son 14 gününü çeker; dönem filtresi listeyi daraltır.',
  customRefresh: 'Klasörü yenile',
  customRefreshing: 'Yenileniyor…',
  customProgress: (completed, total, channel) =>
    `Özel kanallar ${completed}/${total}${channel ? ` · ${channel}` : ''}`,
  customDone: (updated, errors) =>
    errors ? `Özel kanallar güncellendi: ${updated}. Başarısız: ${errors}.` : `Özel kanallar güncellendi: ${updated}.`,
  customAdded: (name) => `${name} eklendi. Videoları için yenile.`,
  customRemove: 'Kaldır',
  customRemoveAria: (name) => `${name} kanalını bu klasörden kaldır`,
  customChannelsLabel: 'Kanalların',
  customEmptyTitle: 'Bu klasör boş',
  customEmptyBody: 'Yukarıya bir YouTube kanal linki, @kullanıcıadı veya UC… id yapıştır. Bu kanallar yalnızca burada takip edilir.',
  customNoVideosTitle: 'Bu aralıkta içerik yok',
  customNoVideosBody: (days, stored) => {
    if (stored <= 0) return 'Henüz kayıtlı video yok. Özel kanalları yenileyerek videoları çek.'
    return days > 0
      ? `Özel kanallarında ${stored} kayıtlı video var ama son ${days} günde yok. Dönemi genişlet veya yenile.`
      : `Özel kanallarında ${stored} kayıtlı video var ama bu filtrelere uyan yok.`
  },
  customInvalidInput: 'Bu bir YouTube kanal linki, @kullanıcıadı ya da UC… id gibi görünmüyor.',
  customUnresolved: 'Bu kanal YouTube üzerinde bulunamadı.',
  customDuplicate: 'Bu kanal zaten bu klasörde.',
  customEmptyList: 'Önce bir kanal ekle.',
  customNeedsKey: 'Özel kanalları yenilemek için Ayarlar\'dan API anahtarı ekle',
  tabSettings: 'Ayarlar',
  settingsTitle: 'Ayarlar',
  settingsClose: 'Kapat',
  apiKeyShow: 'Göster',
  apiKeyHide: 'Gizle',
  apiKeyHelp: 'Anahtar bu tarayıcıda kalır ve yalnızca YouTube Data API\'ye gönderilir.',
  apiKeyTest: 'Anahtarı test et',
  apiKeyTesting: 'Test ediliyor…',
  apiKeyTestEmpty: 'Önce bir anahtar gir.',
  apiKeyTestOk: 'Anahtar çalışıyor.',
  apiKeyTestKey: 'YouTube bu anahtarı reddetti. Anahtarı kontrol et ve YouTube Data API v3\'ün etkin olduğundan emin ol.',
  apiKeyTestQuota: 'Anahtar geçerli ama bugünkü kota bitti.',
  apiKeyTestNetwork: 'YouTube\'a ulaşılamadı. Bağlantını kontrol et.',
  apiKeyTestHttp: (s) => `YouTube beklenmeyen bir hata döndürdü${s ? ` (HTTP ${s})` : ''}.`,
  settingsQuotaTitle: 'Bugünkü kota',
  settingsQuotaLine: (u, r, c) => `${u.toLocaleString('tr-TR')} kullanıldı · ${c.toLocaleString('tr-TR')} birimden ${r.toLocaleString('tr-TR')} kaldı`,
  settingsQuotaUnknown: 'Henüz kullanım kaydı yok.',
  settingsSetKey: 'API anahtarı ekle',
  labelVelocity: 'Hız',
  minVelocityAria: 'Saatlik en az izlenme',
  labelView: 'Görünüm',
  viewAria: 'Video listesi görünümü',
  viewFeed: 'Akış',
  viewSaved: 'Kaydedilenler',
  viewHidden: 'Gizlenenler',
  hideWatched: 'İzlenenleri gizle',
  labelTag: 'Etiket',
  tagFilterAria: 'Kanal etiketine göre filtrele',
  filtersActive: (n) => `${n} filtre etkin`,
  filtersReset: 'Sıfırla',
  sortOutlier: 'Aykırı',
  sortSubRatio: 'Abone oranı',
  sortMomentum: 'İvme',
  sortOutlierTitle: 'İzlenmeyi kanalın medyan videosuyla kıyaslar — patlayan videoları bulur',
  sortSubRatioTitle: 'İzlenmenin kanal abone sayısına oranı',
  sortMomentumTitle: 'Son iki yenileme arasındaki saatlik izlenme — şu an yükselenler',
  metricOutlier: (n) => `${n.toFixed(1)}× ort.`,
  metricSubRatio: (p) => `abonenin %${p >= 10 ? Math.round(p) : p.toFixed(1)}\'i`,
  metricMomentum: (r) => `şu an ${r}`,
  outlierBadgeTitle: (n) => `Bu kanalın tipik videosunun ${n.toFixed(1)} katı`,
  badgeNew: 'Yeni',
  actionHide: 'İlgilenmiyorum',
  actionUnhide: 'Tekrar göster',
  actionSave: 'Kaydet',
  actionUnsave: 'Kayıtlardan çıkar',
  actionWatched: 'İzlendi olarak işaretle',
  actionUnwatched: 'İzlenmedi olarak işaretle',
  emptySavedTitle: 'Henüz kaydedilen yok',
  emptySavedBody: 'Bir videoyu sonra için burada tutmak için yer imi düğmesini kullan.',
  emptyHiddenTitle: 'Gizlenen video yok',
  emptyHiddenBody: 'İlgilenmiyorum dediğin videolar burada görünür.',
  exportCsv: 'CSV dışa aktar',
  exportJson: 'JSON dışa aktar',
  showMore: (n) => `Daha fazla göster (${n} kaldı)`,
  quotaEstimate: (u, c, r) => `≈${u.toLocaleString('tr-TR')} birim · ${c.toLocaleString('tr-TR')} kanal · bugün ${r.toLocaleString('tr-TR')} kaldı`,
  quotaEstimateOver: 'Bugün yeterli kota kalmadı — yenileme erken duracak.',
  quotaEstimateLoading: 'Kota tahmin ediliyor…',
  confirmCustomTitle: 'Bu klasör yenilensin mi?',
  confirmCustomBody: (n) => `${n} özel kanalın son yüklemelerini YouTube Data API ile getirir.`,
  labelChannelSort: 'Sırala',
  filtersButton: 'Filtreler',
  exportMenu: 'Dışa aktar',
  chipMinViews: (label) => `${label} izlenme`,
  chipNoShorts: 'Shorts gizli',
  chipTag: (tag) => `Etiket: ${tag}`,
  chipRemoveAria: (label) => `Filtreyi kaldır: ${label}`,
  bulkActions: 'Toplu işlemler',
  retryShort: 'Yeniden dene',
  quotaShort: (remaining) => `${remaining.toLocaleString('tr')} kota kaldı`,
  channelSortAria: 'Kanalları sırala',
  channelSortName: 'Ad',
  channelSortLastUpload: 'Son yükleme',
  channelSortAvgViews: 'Ort. izlenme',
  channelSortSubscribers: 'Aboneler',
  channelLastUpload: (r) => `Son yükleme ${r}`,
  channelNoUploads: 'Kayıtlı video yok',
  channelAvgViews: (a, m) => `ort. ${a} · medyan ${m}`,
  channelSubs: (n) => `${n} abone`,
  tagsAria: (n) => `${n} etiketleri`,
  tagAddPlaceholder: '+ etiket',
  tagAddAria: (n) => `${n} kanalına etiket ekle`,
  tagRemoveAria: (tag, n) => `${n} kanalından ${tag} etiketini kaldır`,
  tagVisible: 'Görünen kanalları etiketle…',
  tagBulkPlaceholder: 'Etiket adı',
  tagBulkApply: (n) => `${n} kanalı etiketle`,
  tagBulkDone: (n, tag) => `${n} kanal “${tag}” ile etiketlendi.`,
  folderDefaultName: 'Genel',
  foldersAria: 'Kanal klasörleri',
  folderNew: '+ Yeni klasör',
  folderMenu: 'Klasör',
  folderRename: 'Klasörü yeniden adlandır',
  folderDelete: 'Klasörü sil',
  folderNamePlaceholder: 'Klasör adı, ör. Yapay Zeka',
  folderCreate: 'Oluştur',
  folderSave: 'Kaydet',
  folderNotFound: 'Bu klasör artık yok.',
  folderNameEmpty: 'Bir klasör adı gir.',
  folderNameTaken: 'Bu adda bir klasörün zaten var.',
  folderLast: 'Son klasör silinemez.',
  folderDeleteTitle: (name) => `“${name}” klasörü silinsin mi?`,
  folderDeleteBody: (target) =>
    `Hiçbir kanal silinmez. Yalnızca bu klasörde olan kanallar “${target}” klasörüne taşınır.`,
  folderMoveAria: (name) => `${name} kanalını başka klasöre taşı`,
  folderMoveTo: (folder) => `“${folder}” klasörüne taşı`,
  folderMoved: (name, folder) => `${name}, “${folder}” klasörüne taşındı.`,
  tabThumbs: 'Kapaklar',
  thumbSave: 'Kapağı kaydet',
  thumbSaved: 'Kapak kaydedildi',
  thumbAlreadySaved: 'Kapak zaten kayıtlı',
  thumbReloadPage: 'ContentScout güncellendi. Kapak kaydetmek için bu sayfayı yenile.',
  thumbInvalidInput: 'Bu bir YouTube video linki gibi görünmüyor.',
  thumbDownloadFailed: 'Bu videonun kapağı indirilemedi.',
  thumbInputPlaceholder: 'YouTube video linki',
  thumbAddButton: 'Kapağı kaydet',
  thumbHint:
    'YouTube\'da bir videonun üzerine gelip sol üst köşedeki düğmeye bas ya da sağ tıklayıp “Kapağı kaydet”i seç. Skor, videonun izlenmesinin, kaydettiğin andaki tipik kanal izlenmesine oranıdır.',
  thumbIndex: (n) => `${n} kayıtlı kapak`,
  thumbRefresh: 'İzlenmeleri güncelle',
  thumbSearch: 'Başlık veya kanal ara…',
  thumbSortScore: 'Skor',
  thumbSortScoreTitle: 'İzlenmeyi kanalın tipik videosuyla kıyaslar — büyük ve küçük kanallar adil karşılaştırılır',
  thumbSortSaved: 'Son kaydedilen',
  thumbScoreTitle: (score, baseline) =>
    `Bu kanalın tipik videosunun ${score} katı (kaydedildiğinde ${baseline} izlenme)`,
  thumbNoScore: 'Skor yok',
  thumbNoScoreTitle: 'Henüz izlenme verisi yok ya da kanalda kıyaslanacak yeterli video yok',
  thumbEarly: 'erken',
  thumbEarlyTitle: 'Son güncellemede video bir haftalıktan yeniydi; skor hâlâ değişiyor',
  thumbGone: 'Video artık yayında değil',
  thumbGained: (n) => `ilk ölçümden beri +${n}`,
  thumbSavedAgo: (rel) => `Kaydedildi: ${rel}`,
  thumbStatsAgo: (rel) => `İzlenme ölçümü: ${rel}`,
  thumbCopyUrl: 'Video linkini kopyala',
  thumbUrlCopied: 'Video linki kopyalandı',
  thumbDownload: 'Görseli indir',
  thumbRemove: 'Sil',
  thumbRemoveTitle: 'Bu kapak silinsin mi?',
  thumbRemoveBody: ' — kayıtlı görsel ve verileri silinecek.',
  thumbEmptyTitle: 'Henüz kayıtlı kapak yok',
  thumbEmptyBody: 'YouTube\'dan, buradaki bir video kartından ya da yukarıya link yapıştırarak kaydet.',
  thumbNeedsKey: 'İzlenme ve skor için Ayarlar\'dan API anahtarı ekle',
}

const catalogs: Record<Locale, Messages> = { en, tr }

let current: Locale = DEFAULT_LOCALE

export function getLocale(): Locale {
  return current
}

export function setLocale(locale: Locale): void {
  current = locale
}

export function t(): Messages {
  return catalogs[current]
}

export async function persistLocale(locale: Locale): Promise<void> {
  current = locale
  try {
    await chrome.storage?.local.set({ locale })
  } catch {
    /* ignore */
  }
}

export async function hydrateLocale(): Promise<Locale> {
  try {
    const stored = await chrome.storage?.local.get('locale')
    if (isLocale(stored?.locale)) {
      current = stored.locale
      return current
    }
  } catch {
    /* ignore */
  }
  return current
}

export function applyDocumentLocale(locale: Locale = current): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
}

export function localeTag(locale: Locale = current): string {
  return locale === 'tr' ? 'tr-TR' : 'en-US'
}
