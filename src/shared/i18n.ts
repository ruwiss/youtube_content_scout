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
  refreshNeedsKey: 'Add an API key to refresh videos',
  quotaLabel: (remaining) => `${remaining.toLocaleString('en')} left`,
  quotaTitle: (used, remaining, cap) =>
    `${remaining.toLocaleString('en')} of ${cap.toLocaleString('en')} left today. We counted ${used.toLocaleString('en')} units from our calls. Resets at midnight Pacific. This is not Google's live meter.`,
  missingApiKey: 'YouTube API key is missing. Paste it in the header, then refresh.',
  invalidApiKey: 'YouTube rejected the API key.',
  quotaExceeded: 'Daily YouTube Data API quota is used up. It resets at midnight Pacific.',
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
  refreshNeedsKey: 'Videoları tazelemek için API anahtarı gir',
  quotaLabel: (remaining) => `${remaining.toLocaleString('tr')} kaldı`,
  quotaTitle: (used, remaining, cap) =>
    `Bugün ${cap.toLocaleString('tr')} birimden ${remaining.toLocaleString('tr')} kaldı. Bizim sayacımız ${used.toLocaleString('tr')} birim harcadı. Pasifik gece yarısı sıfırlanır. Google'ın canlı sayacı değil.`,
  missingApiKey: 'YouTube API anahtarı yok. Üstteki alana yapıştır, sonra tazele.',
  invalidApiKey: 'YouTube API anahtarını reddetti.',
  quotaExceeded: 'Günlük YouTube Data API kotası doldu. Pasifik gece yarısı sıfırlanır.',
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
