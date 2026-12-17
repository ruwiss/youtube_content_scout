import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type {
  ChannelRow,
  DayWindow,
  FetchProgress,
  MetaInfo,
  SortMode,
  VideoFlags,
  VideoRow,
  VideoView,
} from '../shared/types'
import { APP_NAME, KEEPALIVE_PORT } from '../shared/constants'
import { DAILY_QUOTA_UNITS } from '../youtube/quota'
import { foldText } from '../shared/filter-sort'
import { formatLastUpdate } from '../shared/format'
import { dedupeChannelName } from '../shared/channel-display'
import { BrandMark } from '../shared/BrandMark'
import { LocaleSwitch } from '../shared/LocaleSwitch'
import {
  applyDocumentLocale,
  hydrateLocale,
  persistLocale,
  t,
  type Locale,
} from '../shared/i18n'
import { send } from './send'
import { useDebounced } from './use-debounced'
import { useCustomChannels } from './use-custom-channels'
import { useSavedThumbs } from './use-saved-thumbs'
import { ThumbsTab } from './ThumbsTab'
import { FolderBar } from './FolderBar'
import { VideoCard } from './VideoCard'
import { PagedCatalogue } from './PagedCatalogue'
import { ChannelListRow, normalizeTags } from './ChannelListRow'
import { SettingsPanel } from './SettingsPanel'
import { ConfirmDialog, QuotaEstimateLine, type QuotaEstimateData } from './ConfirmDialog'
import { FilterGroup, Seg, SelectField } from './FilterControls'
import { Caret, Menu, VideoToolbar } from './VideoToolbar'
import {
  CHANNEL_SORTS,
  NEUTRAL_FILTERS,
  countActiveFilters,
  type ChannelSortMode,
  type VideoFilters,
} from './presets'
import { exportChannelBackup, parseChannelBackup } from './export'

type Tab = 'videos' | 'channels' | 'custom' | 'thumbs'
type ActionConfirm = 'scan' | 'refresh' | 'import' | 'custom'

export function App() {
  const [locale, setLocaleState] = useState<Locale>('en')
  const [tab, setTab] = useState<Tab>('videos')
  const [days, setDays] = useState<DayWindow>(7)
  const [hideShorts, setHideShorts] = useState(true)
  const [sortMode, setSortMode] = useState<SortMode>('velocity')
  const [minViews, setMinViews] = useState(0)
  const [minVelocity, setMinVelocity] = useState(0)
  const [minDur, setMinDur] = useState(0)
  const [maxDur, setMaxDur] = useState(0)
  const [tag, setTag] = useState('')
  const [view, setView] = useState<VideoView>('feed')
  const [hideWatched, setHideWatched] = useState(false)
  const [inactiveMonths, setInactiveMonths] = useState(6)
  const [searchInput, setSearchInput] = useState('')
  /** Debounced so typing does not fire a query per keystroke. */
  const search = useDebounced(searchInput, 220)
  const [channelSearch, setChannelSearch] = useState('')
  const [channelSort, setChannelSort] = useState<ChannelSortMode>('name')
  const [showErrorsOnly, setShowErrorsOnly] = useState(false)
  const [bulkTagOpen, setBulkTagOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkTagDraft, setBulkTagDraft] = useState('')
  const [videos, setVideos] = useState<VideoRow[]>([])
  const [channels, setChannels] = useState<ChannelRow[]>([])
  const [meta, setMeta] = useState<MetaInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState<FetchProgress | null>(null)
  const [scanStatus, setScanStatus] = useState('')
  const [error, setError] = useState('')
  const [banner, setBanner] = useState('')
  const [lastErrorCount, setLastErrorCount] = useState(0)
  const [storedCount, setStoredCount] = useState(0)
  const [inWindowCount, setInWindowCount] = useState(0)
  const [hydrated, setHydrated] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const apiKeyRef = useRef('')
  apiKeyRef.current = apiKey
  const hasKey = Boolean(apiKey.trim())
  const didRepairRef = useRef(false)
  const triedDurRef = useRef(new Set<string>())
  const visitRef = useRef<Promise<unknown> | null>(null)
  /** Newest query wins — stale replies that arrive late are ignored. */
  const querySeqRef = useRef(0)
  const [excludeConfirm, setExcludeConfirm] = useState<
    | { kind: 'one'; channelId: string; name: string; fromVideo?: boolean }
    | { kind: 'bulk'; ids: string[]; label: string }
    | null
  >(null)
  const [actionConfirm, setActionConfirm] = useState<ActionConfirm | null>(null)
  const [estimate, setEstimate] = useState<QuotaEstimateData | 'loading' | null>(null)
  const [importPending, setImportPending] = useState<{
    channelIds: string[]
    handles: string[]
    enable: number
    disable: number
  } | null>(null)
  const importFileRef = useRef<HTMLInputElement>(null)

  const custom = useCustomChannels(apiKey, tab === 'custom')
  const thumbs = useSavedThumbs(apiKey, tab === 'thumbs')
  /** The two tabs that share the subscription sync status. */
  const syncTab = tab === 'videos' || tab === 'channels'

  const copy = t()

  const changeLocale = (next: Locale) => {
    void persistLocale(next).then(() => send({ type: 'locale:changed' }))
    applyDocumentLocale(next)
    setLocaleState(next)
  }

  const params = useMemo<VideoFilters>(
    () => ({
      days,
      hideShorts,
      sort: sortMode,
      minViews,
      minVelocity,
      minDur,
      maxDur,
      tag,
      view,
      hideWatched,
      search,
    }),
    [days, hideShorts, sortMode, minViews, minVelocity, minDur, maxDur, tag, view, hideWatched, search],
  )

  const loadQuery = useCallback(async (p: VideoFilters) => {
    const seq = ++querySeqRef.current
    const res = (await send({
      type: 'videos:query',
      days: p.days,
      hideShorts: p.hideShorts,
      search: p.search,
      sort: p.sort,
      minViews: p.minViews,
      minVelocity: p.minVelocity,
      minDurationSec: p.minDur,
      maxDurationSec: p.maxDur,
      tag: p.tag,
      view: p.view,
      hideWatched: p.hideWatched,
    })) as ExtensionMessage
    if (seq !== querySeqRef.current) return

    if (res?.type === 'videos:query:reply') {
      setVideos(res.videos)
      setMeta(res.meta)
      setLastErrorCount(res.meta.errorCount)
      const stored = res.storedCount ?? res.meta.videoCount
      setStoredCount(stored)
      setInWindowCount(res.inWindowCount ?? res.videos.length)
      if (!didRepairRef.current && stored > 0) {
        didRepairRef.current = true
        setBanner(t().bannerRepairingDates)
        void send({ type: 'videos:repairDates' })
      }
      const missingDur = res.videos
        .filter((v) => !(v.durationSeconds && v.durationSeconds > 0))
        .map((v) => v.videoId)
        .filter((id) => !triedDurRef.current.has(id))
      if (missingDur.length && apiKeyRef.current.trim()) {
        const batch = missingDur.slice(0, 80)
        for (const id of batch) triedDurRef.current.add(id)
        setBanner(t().bannerReadingDurations(missingDur.length))
        void send({ type: 'videos:hydrateDurations', videoIds: batch })
      }
    }
    setLoading(false)
  }, [])

  const reloadVideos = useCallback(() => loadQuery(params), [loadQuery, params])

  const loadChannels = useCallback(async () => {
    const res = (await send({ type: 'channels:list' })) as ExtensionMessage
    if (res?.type === 'channels:list:reply') setChannels(res.channels)
    const metaRes = (await send({ type: 'meta:get' })) as ExtensionMessage
    if (metaRes?.type === 'meta:get:reply') {
      setMeta(metaRes.meta)
      setLastErrorCount(metaRes.meta.errorCount)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError('')
      const nextLocale = await hydrateLocale()
      if (!cancelled) {
        applyDocumentLocale(nextLocale)
        setLocaleState(nextLocale)
      }
      const settingsRes = (await send({ type: 'settings:get' })) as ExtensionMessage
      if (settingsRes?.type === 'settings:get:reply' && !cancelled) {
        setDays(settingsRes.settings.defaultDays)
        setHideShorts(settingsRes.settings.hideShorts)
        setSortMode(settingsRes.settings.sortMode ?? 'velocity')
        setMinViews(settingsRes.settings.minViews ?? 0)
        setMinVelocity(settingsRes.settings.minVelocity ?? 0)
        setMinDur(settingsRes.settings.minDurationSec ?? 0)
        setMaxDur(settingsRes.settings.maxDurationSec ?? 0)
        setApiKey(settingsRes.settings.youtubeApiKey ?? '')
      }
      // Roll the visit marker once, before the first query computes "new".
      visitRef.current ??= send({ type: 'visit:start' })
      await visitRef.current
      if (!cancelled) {
        setHydrated(true)
        await loadChannels()
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadChannels])

  useEffect(() => {
    if (!hydrated) return
    void reloadVideos()
    void send({
      type: 'settings:set',
      settings: {
        defaultDays: days,
        hideShorts,
        sortMode,
        minViews,
        minVelocity,
        minDurationSec: minDur,
        maxDurationSec: maxDur,
      },
    })
  }, [hydrated, reloadVideos])

  useEffect(() => {
    if (tab === 'channels') void loadChannels()
  }, [tab, loadChannels])

  useEffect(() => {
    if (!scanning) return
    // While scanning, wake the service worker periodically. If it was killed
    // mid-scan, its recovery picks up the pending result written by the
    // content script and broadcasts channels:complete.
    const timer = setInterval(() => {
      void send({ type: 'channels:status' })
    }, 10_000)
    return () => clearInterval(timer)
  }, [scanning])

  // Quota estimate for the refresh confirm dialogs.
  useEffect(() => {
    if (actionConfirm !== 'refresh' && actionConfirm !== 'custom') {
      setEstimate(null)
      return
    }
    let cancelled = false
    setEstimate('loading')
    void send<ExtensionMessage>({
      type: 'quota:estimate',
      scope: actionConfirm === 'refresh' ? 'force' : 'custom',
      folderId: custom.folderId,
    }).then((res) => {
      if (cancelled) return
      setEstimate(
        res?.type === 'quota:estimate:reply'
          ? { channels: res.channels, units: res.units, remaining: res.remaining }
          : null,
      )
    })
    return () => {
      cancelled = true
    }
  }, [actionConfirm, custom.folderId])

  useEffect(() => {
    const listener = (msg: ExtensionMessage) => {
      const ui = t()
      if (msg.type === 'videos:progress') {
        setFetching(true)
        setProgress(msg.progress)
        if (msg.progress.quotaRemaining != null) {
          const left = msg.progress.quotaRemaining
          setMeta((prev) =>
            prev
              ? { ...prev, quotaRemaining: left, quotaUsed: DAILY_QUOTA_UNITS - left }
              : prev,
          )
        }
        const label =
          msg.progress.mode === 'errors-only'
            ? ui.bannerRetryingErrors
            : msg.progress.mode === 'stale-only'
              ? ui.bannerStaleChannels
              : ui.bannerSync
        setBanner(
          ui.bannerProgress(
            label,
            msg.progress.completed,
            msg.progress.total,
            msg.progress.concurrency,
            msg.progress.currentChannel,
          ),
        )
      }
      if (msg.type === 'videos:complete') {
        setFetching(false)
        setProgress(msg.progress)
        setLastErrorCount(msg.progress.errors)
        setBanner(
          msg.fromCache
            ? ui.bannerFromCache
            : ui.bannerDone(msg.progress.errors, msg.progress.completed),
        )
        void reloadVideos()
        void loadChannels()
      }
      if (msg.type === 'videos:error') {
        setFetching(false)
        setError(msg.message)
      }
      if (msg.type === 'videos:datesRepaired') {
        setBanner(msg.updated > 0 ? ui.bannerDatesUpdated(msg.updated) : ui.bannerListReady)
        void reloadVideos()
      }
      if (msg.type === 'videos:durationsUpdated') {
        if (msg.updated > 0) {
          setBanner(ui.bannerDurationsUpdated(msg.updated))
          void reloadVideos()
        }
      }
      if (msg.type === 'channels:progress') {
        setScanning(true)
        setScanStatus(msg.progress.status)
        if (msg.channels?.length) {
          setTab('channels')
          setChannels((prev) => {
            const map = new Map(prev.map((c) => [c.channelId, c]))
            for (const c of msg.channels ?? []) {
              const old = map.get(c.channelId)
              map.set(
                c.channelId,
                old ? { ...old, ...c, enabled: old.enabled } : { ...c, storedVideoCount: 0 },
              )
            }
            return [...map.values()]
          })
        }
      }
      if (msg.type === 'channels:complete') {
        setScanning(false)
        setTab('channels')
        setChannelSearch('')
        setShowErrorsOnly(false)
        setScanStatus(ui.scanSaved(msg.count))
        void loadChannels()
        void send({ type: 'videos:fetch', mode: 'bootstrap' })
      }
      if (msg.type === 'channels:error') {
        setScanning(false)
        setError(msg.message)
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [reloadVideos, loadChannels, locale])

  /** Distinct tags across all channels (case-insensitive), alphabetical. */
  const allTags = useMemo(() => {
    const seen = new Map<string, string>()
    for (const c of channels) {
      for (const tg of c.tags ?? []) {
        const key = tg.toLocaleLowerCase()
        if (!seen.has(key)) seen.set(key, tg)
      }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, locale === 'tr' ? 'tr' : 'en'))
  }, [channels, locale])

  // A tag filter pointing at a tag that no channel carries any more would hide everything.
  useEffect(() => {
    if (tag && channels.length && !allTags.some((x) => x.toLocaleLowerCase() === tag.toLocaleLowerCase())) {
      setTag('')
    }
  }, [tag, channels.length, allTags])

  const filteredChannels = useMemo(() => {
    const q = foldText(channelSearch.trim())
    let list = channels.map((c) => ({
      ...c,
      name: dedupeChannelName(c.name || c.channelId),
    }))
    if (showErrorsOnly) list = list.filter((c) => c.feedStatus === 'error')
    if (q) {
      list = list.filter(
        (c) =>
          foldText(c.name).includes(q) ||
          foldText(c.channelId).includes(q) ||
          (c.handle && foldText(c.handle).includes(q)) ||
          (c.tags ?? []).some((tg) => foldText(tg).includes(q)),
      )
    }
    const collator = new Intl.Collator(locale === 'tr' ? 'tr' : 'en')
    const metric = (c: ChannelRow): number | undefined =>
      channelSort === 'lastUpload'
        ? c.lastUploadAt
        : channelSort === 'avgViews'
          ? c.avgViews
          : c.subscriberCount
    list.sort((a, b) => {
      if (channelSort === 'name') {
        const ae = a.feedStatus === 'error' ? 0 : 1
        const be = b.feedStatus === 'error' ? 0 : 1
        if (ae !== be) return ae - be
        return collator.compare(a.name, b.name)
      }
      const av = metric(a)
      const bv = metric(b)
      if (av == null && bv == null) return collator.compare(a.name, b.name)
      if (av == null) return 1
      if (bv == null) return -1
      return bv - av || collator.compare(a.name, b.name)
    })
    return list
  }, [channels, channelSearch, showErrorsOnly, channelSort, locale])

  const enabledInView = filteredChannels.filter((c) => c.enabled).length
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0
  const customPct =
    custom.progress && custom.progress.total > 0
      ? Math.round((custom.progress.completed / custom.progress.total) * 100)
      : 0

  const activeFilters = countActiveFilters(params)

  /** Clear every video filter back to "show everything stored". */
  const resetFilters = () => {
    setDays(NEUTRAL_FILTERS.days)
    setHideShorts(NEUTRAL_FILTERS.hideShorts)
    setMinViews(NEUTRAL_FILTERS.minViews)
    setMinVelocity(NEUTRAL_FILTERS.minVelocity)
    setMinDur(NEUTRAL_FILTERS.minDur)
    setMaxDur(NEUTRAL_FILTERS.maxDur)
    setTag(NEUTRAL_FILTERS.tag)
    setView(NEUTRAL_FILTERS.view)
    setHideWatched(NEUTRAL_FILTERS.hideWatched)
    setSearchInput(NEUTRAL_FILTERS.search)
  }

  const updateFlags = (v: VideoRow, flags: Partial<VideoFlags>) => {
    const merged = { ...v.flags, ...flags }
    const leaves =
      (view === 'feed' && (flags.hidden === true || (hideWatched && flags.watched === true))) ||
      (view === 'hidden' && flags.hidden === false) ||
      (view === 'saved' && flags.saved === false)
    setVideos((prev) =>
      leaves
        ? prev.filter((x) => x.videoId !== v.videoId)
        : prev.map((x) => (x.videoId === v.videoId ? { ...x, flags: merged } : x)),
    )
    void send<ExtensionMessage>({ type: 'videos:setFlags', videoIds: [v.videoId], flags }).then((res) => {
      // Undo the optimistic change when the worker did not confirm.
      if (res?.type !== 'videos:setFlags:reply') void reloadVideos()
    })
  }

  const setChannelTags = (channelId: string, tags: string[]) => {
    setChannels((prev) => prev.map((c) => (c.channelId === channelId ? { ...c, tags } : c)))
    void send<ExtensionMessage>({ type: 'channels:setTags', channelIds: [channelId], tags }).then(
      (res) => {
        if (res?.type !== 'channels:setTags:reply') void loadChannels()
      },
    )
  }

  const applyBulkTag = async () => {
    const name = bulkTagDraft.trim()
    if (!name || !filteredChannels.length) return
    // channels:setTags replaces the list, so group channels that end up with the same list.
    const groups = new Map<string, { ids: string[]; tags: string[] }>()
    for (const c of filteredChannels) {
      const tags = normalizeTags([...(c.tags ?? []), name])
      const key = tags.join('\u0000')
      const g = groups.get(key)
      if (g) g.ids.push(c.channelId)
      else groups.set(key, { ids: [c.channelId], tags })
    }
    const count = filteredChannels.length
    setBulkTagOpen(false)
    setBulkTagDraft('')
    await Promise.all(
      [...groups.values()].map((g) =>
        send({ type: 'channels:setTags', channelIds: g.ids, tags: g.tags }),
      ),
    )
    await loadChannels()
    setScanStatus(copy.tagBulkDone(count, name))
  }

  const applyDisableChannel = async (channelId: string) => {
    const res = (await send({
      type: 'channels:setEnabled',
      channelId,
      enabled: false,
    })) as ExtensionMessage
    if (res?.type === 'channels:setEnabled:reply') {
      setChannels((prev) =>
        prev.map((x) => (x.channelId === channelId ? { ...x, enabled: false } : x)),
      )
      setVideos((prev) => prev.filter((v) => v.channelId !== channelId))
      void reloadVideos()
      void loadChannels()
    }
  }

  const applyEnableChannel = async (channelId: string) => {
    const res = (await send({
      type: 'channels:setEnabled',
      channelId,
      enabled: true,
    })) as ExtensionMessage
    if (res?.type === 'channels:setEnabled:reply') {
      setChannels((prev) =>
        prev.map((x) => (x.channelId === res.channel.channelId ? { ...x, ...res.channel } : x)),
      )
      void reloadVideos()
    }
  }

  const toggleChannel = (c: ChannelRow) => {
    if (c.enabled) {
      setExcludeConfirm({ kind: 'one', channelId: c.channelId, name: c.name })
      return
    }
    void applyEnableChannel(c.channelId)
  }

  const disableChannelFromVideo = (channelId: string, name: string, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setExcludeConfirm({ kind: 'one', channelId, name, fromVideo: true })
  }

  const setAll = (enabled: boolean) => {
    if (!enabled) {
      setExcludeConfirm({
        kind: 'bulk',
        ids: channels.map((c) => c.channelId),
        label: copy.allChannelsLabel(channels.length),
      })
      return
    }
    void (async () => {
      await send({ type: 'channels:setAllEnabled', enabled: true })
      await loadChannels()
      await reloadVideos()
    })()
  }

  const setFiltered = (enabled: boolean) => {
    const ids = filteredChannels.map((c) => c.channelId)
    if (!enabled) {
      setExcludeConfirm({
        kind: 'bulk',
        ids,
        label: copy.visibleChannelsLabel(ids.length),
      })
      return
    }
    void (async () => {
      await send({ type: 'channels:setEnabledBulk', channelIds: ids, enabled: true })
      await loadChannels()
      await reloadVideos()
    })()
  }

  const confirmExclude = async () => {
    if (!excludeConfirm) return
    const pending = excludeConfirm
    setExcludeConfirm(null)
    if (pending.kind === 'one') {
      await applyDisableChannel(pending.channelId)
      return
    }
    await send({
      type: 'channels:setEnabledBulk',
      channelIds: pending.ids,
      enabled: false,
    })
    await loadChannels()
    await reloadVideos()
  }

  const requestScan = () => setActionConfirm('scan')
  const requestRefresh = () => setActionConfirm('refresh')

  const confirmAction = () => {
    if (!actionConfirm) return
    const action = actionConfirm
    setActionConfirm(null)
    setError('')
    if (action === 'scan') {
      chrome.runtime.connect({ name: KEEPALIVE_PORT })
      void send({ type: 'channels:scan' })
      return
    }
    if (action === 'custom') {
      void custom.refreshAll()
      return
    }
    if (action === 'import') {
      const pending = importPending
      setImportPending(null)
      if (!pending) return
      void (async () => {
        const res = (await send({
          type: 'channels:importApply',
          channelIds: pending.channelIds,
          handles: pending.handles,
        })) as ExtensionMessage
        if (res?.type === 'channels:importApply:reply') {
          setScanStatus(copy.importDone(res.matched))
        }
        await loadChannels()
        await reloadVideos()
      })()
      return
    }
    void (async () => {
      await send({ type: 'settings:set', settings: { youtubeApiKey: apiKey.trim() } })
      await send({ type: 'videos:fetch', force: true, days })
    })()
  }

  const cancelAction = useCallback(() => {
    setActionConfirm(null)
    setImportPending(null)
  }, [])

  const retryErrors = () => {
    setError('')
    void (async () => {
      await send({ type: 'settings:set', settings: { youtubeApiKey: apiKey.trim() } })
      await send({ type: 'videos:fetch', retryErrors: true, days })
    })()
  }

  const findInactive = () => {
    void (async () => {
      const res = (await send({
        type: 'channels:inactive',
        months: inactiveMonths,
      })) as ExtensionMessage
      if (res?.type !== 'channels:inactive:reply') return
      if (!res.channelIds.length) {
        setScanStatus(copy.inactiveNone)
        return
      }
      setExcludeConfirm({
        kind: 'bulk',
        ids: res.channelIds,
        label: copy.inactiveChannelsLabel(res.channelIds.length, inactiveMonths),
      })
    })()
  }

  const exportActive = () => {
    const active = channels.filter((c) => c.enabled)
    if (!active.length) {
      setScanStatus(copy.exportEmpty)
      return
    }
    exportChannelBackup(active)
  }

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const { channelIds, handles } = parseChannelBackup(await file.text())
      const idSet = new Set(channelIds)
      const handleSet = new Set(handles.map((h) => h.toLowerCase()))
      const matched = channels.filter(
        (c) => idSet.has(c.channelId) || (c.handle && handleSet.has(c.handle.toLowerCase())),
      ).length
      setImportPending({
        channelIds,
        handles,
        enable: matched,
        disable: channels.length - matched,
      })
      setActionConfirm('import')
    } catch {
      setError(copy.importInvalid)
    }
  }

  const indexLine =
    tab === 'videos'
      ? copy.indexVideos(videos.length, storedCount, meta?.enabledCount ?? 0)
      : tab === 'channels'
        ? copy.indexChannels(filteredChannels.length, enabledInView)
        : tab === 'custom'
          ? copy.customIndex(custom.channels.length, custom.videos.length)
          : copy.thumbIndex(thumbs.thumbs.length)

  const emptyExtra =
    storedCount > 0
      ? inWindowCount > 0
        ? days === 0
          ? ''
          : copy.emptyInWindow(days, inWindowCount)
        : days === 0
          ? ''
          : copy.emptyNoneInDays(days)
      : ''

  /** Save-cover action shared by the Videos and Custom cards. */
  const thumbProps = (videoId: string) => ({
    onSaveThumb: () => void thumbs.save(videoId),
    thumbSaved: thumbs.savedIds.has(videoId),
    thumbSaving: thumbs.saving.has(videoId),
  })

  const keyHint = hasKey ? undefined : copy.refreshNeedsKey
  const errCount = meta?.errorCount || lastErrorCount
  const videosResetKey = JSON.stringify(params)
  const customResetKey = JSON.stringify([
    custom.folderId,
    custom.days,
    custom.hideShorts,
    custom.sort,
    custom.minViews,
    custom.minVelocity,
    custom.minDur,
    custom.maxDur,
    custom.searchInput.trim(),
  ])

  // One-off status notes ("durations written", "list ready") fade out on their own.
  useEffect(() => {
    if (!banner || fetching) return
    const timer = setTimeout(() => setBanner(''), 8000)
    return () => clearTimeout(timer)
  }, [banner, fetching])

  return (
    <div className="app">
      <nav className="rail" aria-label={copy.navAria}>
        <div className="rail-brand">
          <BrandMark size={28} />
          <span className="wordmark">{APP_NAME}</span>
        </div>
        <div className="rail-links">
          <button
            type="button"
            className={`rail-link ${tab === 'videos' ? 'is-active' : ''}`}
            onClick={() => setTab('videos')}
          >
            {copy.tabVideos}
          </button>
          <button
            type="button"
            className={`rail-link ${tab === 'channels' ? 'is-active' : ''}`}
            onClick={() => setTab('channels')}
          >
            {copy.tabChannels}
            {meta ? (
              <span className="rail-count">
                {meta.enabledCount}/{meta.channelCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className={`rail-link ${tab === 'custom' ? 'is-active' : ''}`}
            onClick={() => setTab('custom')}
          >
            {copy.tabCustom}
            {custom.totalChannels ? <span className="rail-count">{custom.totalChannels}</span> : null}
          </button>
          <button
            type="button"
            className={`rail-link ${tab === 'thumbs' ? 'is-active' : ''}`}
            onClick={() => setTab('thumbs')}
          >
            {copy.tabThumbs}
            {thumbs.thumbs.length ? <span className="rail-count">{thumbs.thumbs.length}</span> : null}
          </button>
          <button
            type="button"
            className={`rail-link rail-settings ${settingsOpen ? 'is-active' : ''}`}
            aria-haspopup="dialog"
            onClick={() => setSettingsOpen(true)}
          >
            {copy.tabSettings}
            {!hasKey ? <span className="rail-dot" role="img" aria-label={copy.refreshNeedsKey} /> : null}
          </button>
        </div>
        <LocaleSwitch locale={locale} onChange={changeLocale} />
      </nav>

      <div className="stage">
        <header className="index-head">
          <div className="index-titles">
            <p className="index-line">{indexLine}</p>
            {syncTab ? (
              <p className="status-line">
                <span title={copy.refreshHint}>
                  {copy.syncedPrefix}{' '}
                  <strong>
                    {formatLastUpdate(meta?.lastFullFeedSyncAt ?? meta?.lastPartialFeedSyncAt)}
                  </strong>
                </span>
                {!hasKey ? (
                  <button type="button" className="link-btn" onClick={() => setSettingsOpen(true)}>
                    {copy.settingsSetKey}
                  </button>
                ) : null}
                {hasKey && meta?.quotaRemaining != null ? (
                  <span
                    className="quota-chip"
                    title={copy.quotaTitle(
                      meta.quotaUsed ?? DAILY_QUOTA_UNITS - meta.quotaRemaining,
                      meta.quotaRemaining,
                      DAILY_QUOTA_UNITS,
                    )}
                  >
                    {copy.quotaShort(meta.quotaRemaining)}
                  </span>
                ) : null}
                {errCount > 0 ? (
                  <span className="status-warn">
                    {copy.errorsLabel} <strong>{errCount}</strong>
                    {!fetching ? (
                      <button
                        type="button"
                        className="link-btn"
                        disabled={!hasKey}
                        title={keyHint ?? copy.retryErrors(errCount)}
                        onClick={retryErrors}
                      >
                        {copy.retryShort}
                      </button>
                    ) : null}
                  </span>
                ) : null}
                {banner && !fetching ? <span className="status-note">{banner}</span> : null}
              </p>
            ) : null}
          </div>
          <div className="index-actions">
            {tab === 'videos' ? (
              <>
                <button
                  className="btn btn-ghost"
                  type="button"
                  disabled={scanning}
                  data-state={scanning ? 'loading' : undefined}
                  onClick={requestScan}
                >
                  {scanning ? copy.scanning : copy.scanSubs}
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={fetching || !meta?.enabledCount || !hasKey}
                  title={keyHint}
                  data-state={fetching ? 'loading' : undefined}
                  onClick={requestRefresh}
                >
                  {fetching ? copy.refreshing : copy.refresh}
                </button>
              </>
            ) : tab === 'channels' ? (
              <button
                className="btn btn-primary"
                type="button"
                disabled={fetching || !meta?.enabledCount || !hasKey}
                title={keyHint}
                data-state={fetching ? 'loading' : undefined}
                onClick={() => {
                  void (async () => {
                    await send({ type: 'settings:set', settings: { youtubeApiKey: apiKey.trim() } })
                    await send({ type: 'videos:fetch', mode: 'stale-only', days })
                  })()
                }}
              >
                {copy.syncEnabled}
              </button>
            ) : tab === 'thumbs' ? (
              <button
                className="btn btn-primary"
                type="button"
                disabled={thumbs.refreshing || !thumbs.thumbs.length || !hasKey}
                title={hasKey ? undefined : copy.thumbNeedsKey}
                data-state={thumbs.refreshing ? 'loading' : undefined}
                onClick={() => void thumbs.refresh(false)}
              >
                {thumbs.refreshing ? copy.refreshing : copy.thumbRefresh}
              </button>
            ) : (
              <button
                className="btn btn-primary"
                type="button"
                disabled={custom.running || !custom.channels.length || !hasKey}
                title={hasKey ? undefined : copy.customNeedsKey}
                data-state={custom.running ? 'loading' : undefined}
                onClick={() => setActionConfirm('custom')}
              >
                {custom.running ? copy.customRefreshing : copy.customRefresh}
              </button>
            )}
            {fetching && syncTab ? (
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => void send({ type: 'videos:cancel' })}
              >
                {copy.cancel}
              </button>
            ) : null}
          </div>
        </header>

        {tab === 'videos' ? (
          <VideoToolbar
            view={view}
            onView={setView}
            days={days}
            onDays={setDays}
            sort={sortMode}
            onSort={setSortMode}
            search={searchInput}
            onSearch={setSearchInput}
            minViews={minViews}
            onMinViews={setMinViews}
            minVelocity={minVelocity}
            onMinVelocity={setMinVelocity}
            minDur={minDur}
            onMinDur={setMinDur}
            maxDur={maxDur}
            onMaxDur={setMaxDur}
            hideShorts={hideShorts}
            onHideShorts={setHideShorts}
            hideWatched={hideWatched}
            onHideWatched={setHideWatched}
            tags={allTags}
            tag={tag}
            onTag={setTag}
            exportRows={videos}
          />
        ) : tab === 'channels' ? (
          <section className="toolbar" aria-label={copy.searchChannels}>
            <div className="toolbar-row">
              <input
                className="search toolbar-search"
                type="search"
                placeholder={copy.searchChannels}
                aria-label={copy.searchChannels}
                value={channelSearch}
                onChange={(e) => setChannelSearch(e.target.value)}
              />
              <SelectField
                label={copy.labelChannelSort}
                value={channelSort}
                onPick={setChannelSort}
                options={CHANNEL_SORTS.map((id) => ({
                  id,
                  label:
                    id === 'name'
                      ? copy.channelSortName
                      : id === 'lastUpload'
                        ? copy.channelSortLastUpload
                        : id === 'avgViews'
                          ? copy.channelSortAvgViews
                          : copy.channelSortSubscribers,
                }))}
              />
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={showErrorsOnly}
                  onChange={(e) => setShowErrorsOnly(e.target.checked)}
                />
                {copy.errorsOnly}
              </label>
              <div className="toolbar-end">
                <button
                  type="button"
                  className={`btn btn-secondary filter-toggle ${bulkOpen ? 'is-open' : ''}`}
                  aria-expanded={bulkOpen}
                  onClick={() => setBulkOpen((v) => !v)}
                >
                  {copy.bulkActions}
                  <Caret />
                </button>
                <Menu label={copy.exportMenu}>
                  {(close) => (
                    <>
                      <button
                        type="button"
                        className="menu-item"
                        onClick={() => {
                          exportActive()
                          close()
                        }}
                      >
                        {copy.exportActive}
                      </button>
                      <button
                        type="button"
                        className="menu-item"
                        onClick={() => {
                          importFileRef.current?.click()
                          close()
                        }}
                      >
                        {copy.importActive}
                      </button>
                    </>
                  )}
                </Menu>
                <input
                  ref={importFileRef}
                  type="file"
                  accept="application/json,.json"
                  style={{ display: 'none' }}
                  onChange={(e) => void onImportFile(e)}
                />
              </div>
            </div>
            {bulkOpen ? (
              <div className="filter-panel">
                <div className="filter-panel-toggles">
                  <button className="btn btn-secondary" type="button" onClick={() => setFiltered(true)}>
                    {copy.enableVisible}
                  </button>
                  <button className="btn btn-secondary" type="button" onClick={() => setFiltered(false)}>
                    {copy.disableVisible}
                  </button>
                  <button className="btn btn-ghost" type="button" onClick={() => setAll(true)}>
                    {copy.enableAll}
                  </button>
                  <button className="btn btn-ghost" type="button" onClick={() => setAll(false)}>
                    {copy.disableAll}
                  </button>
                </div>
                <FilterGroup label={copy.labelInactive}>
                  <Seg
                    value={inactiveMonths}
                    onPick={setInactiveMonths}
                    aria={copy.inactiveAria}
                    options={[3, 6, 12].map((m) => ({ id: m, label: copy.inactiveMonthsLabel(m) }))}
                  />
                  <button className="btn btn-secondary" type="button" onClick={findInactive}>
                    {copy.disableInactive}
                  </button>
                </FilterGroup>
                <FilterGroup label={copy.labelTag}>
                  {bulkTagOpen ? (
                    <form
                      className="bulk-tag"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void applyBulkTag()
                      }}
                    >
                      <input
                        className="search"
                        autoFocus
                        value={bulkTagDraft}
                        maxLength={32}
                        placeholder={copy.tagBulkPlaceholder}
                        aria-label={copy.tagBulkPlaceholder}
                        onChange={(e) => setBulkTagDraft(e.target.value)}
                      />
                      <button
                        className="btn btn-primary"
                        type="submit"
                        disabled={!bulkTagDraft.trim() || !filteredChannels.length}
                      >
                        {copy.tagBulkApply(filteredChannels.length)}
                      </button>
                      <button
                        className="btn btn-ghost"
                        type="button"
                        onClick={() => {
                          setBulkTagOpen(false)
                          setBulkTagDraft('')
                        }}
                      >
                        {copy.dismiss}
                      </button>
                    </form>
                  ) : (
                    <button
                      className="btn btn-secondary"
                      type="button"
                      disabled={!filteredChannels.length}
                      onClick={() => setBulkTagOpen(true)}
                    >
                      {copy.tagVisible}
                    </button>
                  )}
                </FilterGroup>
              </div>
            ) : null}
          </section>
        ) : tab === 'custom' ? (
          <>
            <FolderBar
              folders={custom.folders}
              counts={custom.folderCounts}
              folderId={custom.folderId}
              onPick={custom.pickFolder}
              onAdd={custom.addFolder}
              onRename={custom.renameFolder}
              onRemove={custom.removeFolder}
            />
            <VideoToolbar
              days={custom.days}
              onDays={custom.setDays}
              sort={custom.sort}
              onSort={custom.setSort}
              search={custom.searchInput}
              onSearch={custom.setSearchInput}
              minViews={custom.minViews}
              onMinViews={custom.setMinViews}
              minVelocity={custom.minVelocity}
              onMinVelocity={custom.setMinVelocity}
              minDur={custom.minDur}
              onMinDur={custom.setMinDur}
              maxDur={custom.maxDur}
              onMaxDur={custom.setMaxDur}
              hideShorts={custom.hideShorts}
              onHideShorts={custom.setHideShorts}
              exportRows={custom.videos}
            />
          </>
        ) : null}

        {error ? <div className="notice error">{error}</div> : null}
        {scanStatus ? <div className="notice">{scanStatus}</div> : null}
        {tab !== 'thumbs' && thumbs.notice?.kind === 'error' ? (
          <div className="notice error">{thumbs.notice.text}</div>
        ) : null}

        {syncTab && fetching ? (
          <div className="notice progress" role="status">
            <div className="notice-body">
              <div>{banner}</div>
              {progress ? (
                <div className="progress-track">
                  <div className="progress-fill" style={{ transform: `scaleX(${pct / 100})` }} />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {tab === 'videos' ? (
          loading ? (
            <div className="skeleton-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton" />
              ))}
            </div>
          ) : view === 'feed' && !meta?.channelCount ? (
            <div className="empty">
              <h2>{copy.emptyNoSubsTitle}</h2>
              <p>{copy.emptyNoSubsBody}</p>
              <button className="btn btn-primary" type="button" onClick={requestScan}>
                {copy.scanSubscriptions}
              </button>
            </div>
          ) : view === 'feed' && !meta?.enabledCount ? (
            <div className="empty">
              <h2>{copy.emptyNoEnabledTitle}</h2>
              <p>{copy.emptyNoEnabledBody}</p>
              <button className="btn btn-primary" type="button" onClick={() => setTab('channels')}>
                {copy.goToChannels}
              </button>
            </div>
          ) : videos.length === 0 && view !== 'feed' ? (
            <div className="empty">
              <h2>{view === 'saved' ? copy.emptySavedTitle : copy.emptyHiddenTitle}</h2>
              <p>{view === 'saved' ? copy.emptySavedBody : copy.emptyHiddenBody}</p>
              {activeFilters > 1 ? (
                <div className="empty-actions">
                  <button className="btn btn-secondary" type="button" onClick={resetFilters}>
                    {copy.filtersReset}
                  </button>
                </div>
              ) : null}
            </div>
          ) : videos.length === 0 ? (
            <div className="empty">
              <h2>{copy.emptyNoVideosTitle}</h2>
              <p>
                {fetching
                  ? copy.emptySyncing
                  : storedCount > 0
                    ? copy.emptyHasStored(storedCount, emptyExtra)
                    : copy.emptyNoStored}
              </p>
              {!fetching ? (
                <div className="empty-actions">
                  <button className="btn btn-primary" type="button" onClick={resetFilters}>
                    {copy.showAllStored}
                  </button>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    disabled={!meta?.enabledCount || !hasKey}
                    title={keyHint}
                    onClick={requestRefresh}
                  >
                    {copy.refresh}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <PagedCatalogue
              items={videos}
              resetKey={videosResetKey}
              getKey={(v) => v.videoId}
              render={(v) => {
                const name = dedupeChannelName(v.channelName)
                return (
                  <VideoCard
                    video={v}
                    sort={sortMode}
                    view={view}
                    onFlags={(flags) => updateFlags(v, flags)}
                    onExclude={(e) => disableChannelFromVideo(v.channelId, name, e)}
                    excludeAria={copy.excludeChannelAria(name)}
                    {...thumbProps(v.videoId)}
                  />
                )
              }}
            />
          )
        ) : tab === 'channels' ? (
          <div className="channel-sheet">
            <p className="status-line">
              <span>{copy.listedChannels(filteredChannels.length, enabledInView)}</span>
              <span>{copy.disabledNotSynced}</span>
            </p>

            {!channels.length ? (
              <div className="empty">
                <h2>{copy.emptyChannelsTitle}</h2>
                <p>{copy.emptyChannelsBody}</p>
                <button className="btn btn-primary" type="button" onClick={requestScan}>
                  {copy.scan}
                </button>
              </div>
            ) : filteredChannels.length === 0 ? (
              <div className="empty">
                <h2>{copy.emptyNoResultsTitle}</h2>
                <p>{copy.emptyNoResultsBody}</p>
              </div>
            ) : (
              <div className="channel-list">
                {filteredChannels.map((c) => (
                  <ChannelListRow
                    key={c.channelId}
                    channel={c}
                    onToggle={toggleChannel}
                    onSetTags={setChannelTags}
                  />
                ))}
              </div>
            )}
          </div>
        ) : tab === 'thumbs' ? (
          <ThumbsTab saved={thumbs} hasKey={hasKey} onOpenSettings={() => setSettingsOpen(true)} />
        ) : (
          <div className="custom-sheet">
            <form
              className="custom-add"
              onSubmit={(e) => {
                e.preventDefault()
                void custom.addChannel()
              }}
            >
              <input
                className="search custom-input"
                aria-label={copy.customAddPlaceholder}
                placeholder={copy.customAddPlaceholder}
                value={custom.addInput}
                onChange={(e) => custom.setAddInput(e.target.value)}
                spellCheck={false}
                autoComplete="off"
              />
              <button
                className="btn btn-primary"
                type="submit"
                disabled={custom.adding || !custom.addInput.trim()}
                data-state={custom.adding ? 'loading' : undefined}
              >
                {copy.customAddButton}
              </button>
            </form>
            <p className="hint">{copy.customAddHint}</p>
            {!hasKey ? (
              <p className="hint">
                {copy.customNeedsKey}{' '}
                <button type="button" className="link-btn" onClick={() => setSettingsOpen(true)}>
                  {copy.settingsSetKey}
                </button>
              </p>
            ) : null}

            {custom.notice ? (
              <div className={`notice ${custom.notice.kind === 'error' ? 'error' : 'ok'}`}>
                {custom.notice.text}
              </div>
            ) : null}

            {custom.running && custom.progress ? (
              <div className="notice progress">
                <div className="notice-body">
                  <div>
                    {copy.customProgress(
                      custom.progress.completed,
                      custom.progress.total,
                      custom.progress.currentChannel,
                    )}
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ transform: `scaleX(${customPct / 100})` }} />
                  </div>
                </div>
              </div>
            ) : null}

            {custom.channels.length ? (
              <div className="chip-block">
                <span className="filter-label">{copy.customChannelsLabel}</span>
                <ul className="chips">
                  {custom.channels.map((c) => (
                    <li
                      key={c.channelId}
                      className={`chip ${c.feedStatus === 'error' ? 'has-error' : ''}`}
                      title={c.feedError || c.handle || c.url}
                    >
                      <span className="chip-name">{c.name}</span>
                      {custom.folders.length > 1 ? (
                        <select
                          className="chip-move"
                          value=""
                          title={copy.folderMoveAria(c.name)}
                          aria-label={copy.folderMoveAria(c.name)}
                          onChange={(e) => void custom.moveChannel(c, e.target.value)}
                        >
                          <option value="" disabled hidden>
                            →
                          </option>
                          {custom.folders
                            .filter((f) => f.id !== custom.folderId)
                            .map((f) => (
                              <option key={f.id} value={f.id}>
                                {copy.folderMoveTo(f.name)}
                              </option>
                            ))}
                        </select>
                      ) : null}
                      <button
                        type="button"
                        className="chip-remove"
                        aria-label={copy.customRemoveAria(c.name)}
                        title={copy.customRemove}
                        onClick={() => void custom.removeChannel(c.channelId)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!custom.loaded ? (
              <div className="skeleton-grid">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton" />
                ))}
              </div>
            ) : !custom.channels.length ? (
              <div className="empty">
                <h2>{copy.customEmptyTitle}</h2>
                <p>{copy.customEmptyBody}</p>
              </div>
            ) : custom.videos.length === 0 ? (
              <div className="empty">
                <h2>{copy.customNoVideosTitle}</h2>
                <p>{copy.customNoVideosBody(custom.days, custom.storedCount)}</p>
              </div>
            ) : (
              <PagedCatalogue
                items={custom.videos}
                resetKey={customResetKey}
                getKey={(v) => v.videoId}
                render={(v) => <VideoCard video={v} sort={custom.sort} {...thumbProps(v.videoId)} />}
              />
            )}
          </div>
        )}

        <footer className="colophon">{copy.colophon}</footer>
      </div>

      {excludeConfirm ? (
        <ConfirmDialog
          title={excludeConfirm.kind === 'one' ? copy.excludeOneTitle : copy.excludeBulkTitle}
          confirmLabel={copy.exclude}
          onCancel={() => setExcludeConfirm(null)}
          onConfirm={() => void confirmExclude()}
        >
          {excludeConfirm.kind === 'one' ? (
            <>
              <strong>{excludeConfirm.name}</strong>
              {copy.excludeOneBody}
            </>
          ) : (
            <>
              <strong>{excludeConfirm.label}</strong>
              {copy.excludeBulkBody}
            </>
          )}
        </ConfirmDialog>
      ) : null}

      {actionConfirm ? (
        <ConfirmDialog
          title={
            actionConfirm === 'scan'
              ? copy.confirmScanTitle
              : actionConfirm === 'import'
                ? copy.importConfirmTitle
                : actionConfirm === 'custom'
                  ? copy.confirmCustomTitle
                  : copy.confirmRefreshTitle
          }
          confirmLabel={
            actionConfirm === 'scan'
              ? copy.confirmScan
              : actionConfirm === 'import'
                ? copy.importActive
                : copy.confirmRefresh
          }
          extra={
            actionConfirm === 'refresh' || actionConfirm === 'custom' ? (
              <QuotaEstimateLine estimate={estimate} />
            ) : null
          }
          onCancel={cancelAction}
          onConfirm={confirmAction}
        >
          {actionConfirm === 'scan'
            ? copy.confirmScanBody
            : actionConfirm === 'import'
              ? copy.importConfirmBody(importPending?.enable ?? 0, importPending?.disable ?? 0)
              : actionConfirm === 'custom'
                ? copy.confirmCustomBody(custom.channels.length)
                : copy.confirmRefreshBody(meta?.enabledCount ?? 0)}
        </ConfirmDialog>
      ) : null}

      {settingsOpen ? (
        <SettingsPanel
          apiKey={apiKey}
          onApiKeyChange={setApiKey}
          meta={meta}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  )
}
