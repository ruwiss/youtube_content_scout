import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type {
  Channel,
  DayWindow,
  FetchProgress,
  MetaInfo,
  SortMode,
  Video,
} from '../shared/types'
import { DAY_OPTIONS, MIN_VIEWS_PRESETS, MIN_DURATION_PRESETS, MAX_DURATION_PRESETS, APP_NAME, KEEPALIVE_PORT } from '../shared/constants'
import { DAILY_QUOTA_UNITS } from '../youtube/quota'
import {
  formatDuration,
  formatLastUpdate,
  formatRelativeTime,
  formatViews,
  minViewsLabel,
} from '../shared/format'
import { formatVelocity, videoVelocity } from '../shared/filter-sort'
import {
  avatarLetter,
  channelSecondaryLabel,
  dedupeChannelName,
} from '../shared/channel-display'
import { BrandMark } from '../shared/BrandMark'
import { LocaleSwitch } from '../shared/LocaleSwitch'
import {
  applyDocumentLocale,
  hydrateLocale,
  persistLocale,
  t,
  type Locale,
} from '../shared/i18n'
import { VideoThumb } from './VideoThumb'

function send<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg).catch(() => undefined) as Promise<T>
}

type Tab = 'videos' | 'channels'

function statusLabel(c: Channel): { text: string; cls: string } {
  const copy = t()
  if (!c.enabled) return { text: copy.statusOff, cls: 'pending' }
  if (c.feedStatus === 'ok') return { text: copy.statusOk, cls: 'ok' }
  if (c.feedStatus === 'error') return { text: copy.statusError, cls: 'error' }
  return { text: copy.statusPending, cls: 'pending' }
}

export function App() {
  const [locale, setLocaleState] = useState<Locale>('en')
  const [tab, setTab] = useState<Tab>('videos')
  const [days, setDays] = useState<DayWindow>(7)
  const [hideShorts, setHideShorts] = useState(true)
  const [sortMode, setSortMode] = useState<SortMode>('velocity')
  const [minViews, setMinViews] = useState(0)
  const [minDur, setMinDur] = useState(0)
  const [maxDur, setMaxDur] = useState(0)
  const [inactiveMonths, setInactiveMonths] = useState(6)
  const [search, setSearch] = useState('')
  const [channelSearch, setChannelSearch] = useState('')
  const [showErrorsOnly, setShowErrorsOnly] = useState(false)
  const [videos, setVideos] = useState<Video[]>([])
  const [channels, setChannels] = useState<Channel[]>([])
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
  const apiKeyRef = useRef('')
  apiKeyRef.current = apiKey
  const didRepairRef = useRef(false)
  const triedDurRef = useRef(new Set<string>())
  const [excludeConfirm, setExcludeConfirm] = useState<
    | { kind: 'one'; channelId: string; name: string; fromVideo?: boolean }
    | { kind: 'bulk'; ids: string[]; label: string }
    | null
  >(null)
  const [actionConfirm, setActionConfirm] = useState<'scan' | 'refresh' | 'import' | null>(null)
  const [importPending, setImportPending] = useState<{
    channelIds: string[]
    handles: string[]
    enable: number
    disable: number
  } | null>(null)
  const importFileRef = useRef<HTMLInputElement>(null)

  const copy = t()

  const changeLocale = (next: Locale) => {
    void persistLocale(next)
    applyDocumentLocale(next)
    setLocaleState(next)
  }

  const loadQuery = useCallback(
    async (
      d: DayWindow,
      shortsHidden: boolean,
      q: string,
      sort: SortMode,
      minV: number,
      minD = 0,
      maxD = 0,
    ) => {
      const res = (await send({
        type: 'videos:query',
        days: d,
        hideShorts: shortsHidden,
        search: q,
        sort,
        minViews: minV,
        minDurationSec: minD,
        maxDurationSec: maxD,
      })) as ExtensionMessage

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
    },
    [],
  )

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
        setMinDur(settingsRes.settings.minDurationSec ?? 0)
        setMaxDur(settingsRes.settings.maxDurationSec ?? 0)
        setApiKey(settingsRes.settings.youtubeApiKey ?? '')
      }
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
    void loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
    void send({
      type: 'settings:set',
      settings: {
        defaultDays: days,
        hideShorts,
        sortMode,
        minViews,
        minDurationSec: minDur,
        maxDurationSec: maxDur,
      },
    })
  }, [hydrated, days, hideShorts, search, sortMode, minViews, minDur, maxDur, loadQuery])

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
        void loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
        void loadChannels()
      }
      if (msg.type === 'videos:error') {
        setFetching(false)
        setError(msg.message)
      }
      if (msg.type === 'videos:datesRepaired') {
        setBanner(msg.updated > 0 ? ui.bannerDatesUpdated(msg.updated) : ui.bannerListReady)
        void loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
      }
      if (msg.type === 'videos:durationsUpdated') {
        if (msg.updated > 0) {
          setBanner(ui.bannerDurationsUpdated(msg.updated))
          void loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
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
              map.set(c.channelId, old ? { ...old, ...c, enabled: old.enabled } : c)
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
  }, [loadQuery, loadChannels, days, hideShorts, search, sortMode, minViews, minDur, maxDur, locale])

  const filteredChannels = useMemo(() => {
    const q = channelSearch.trim().toLowerCase()
    let list = channels.map((c) => ({
      ...c,
      name: dedupeChannelName(c.name || c.channelId),
    }))
    if (showErrorsOnly) list = list.filter((c) => c.feedStatus === 'error')
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.channelId.toLowerCase().includes(q) ||
          (c.handle && c.handle.toLowerCase().includes(q)),
      )
    }
    list.sort((a, b) => {
      const ae = a.feedStatus === 'error' ? 0 : 1
      const be = b.feedStatus === 'error' ? 0 : 1
      if (ae !== be) return ae - be
      return a.name.localeCompare(b.name, locale === 'tr' ? 'tr' : 'en')
    })
    return list
  }, [channels, channelSearch, showErrorsOnly, locale])

  const enabledInView = filteredChannels.filter((c) => c.enabled).length
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0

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
      void loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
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
        prev.map((x) => (x.channelId === res.channel.channelId ? res.channel : x)),
      )
      void loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
    }
  }

  const toggleChannel = (c: Channel) => {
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
      await loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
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
      await loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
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
    await loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
  }

  const requestScan = () => {
    setActionConfirm('scan')
  }

  const requestRefresh = () => {
    setActionConfirm('refresh')
  }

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
        await loadQuery(days, hideShorts, search, sortMode, minViews, minDur, maxDur)
      })()
      return
    }
    void (async () => {
      await send({ type: 'settings:set', settings: { youtubeApiKey: apiKey.trim() } })
      await send({ type: 'videos:fetch', force: true, days })
    })()
  }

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
    const payload = {
      app: APP_NAME,
      kind: 'channel-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      channels: active.map((c) => ({
        channelId: c.channelId,
        handle: c.handle,
        name: c.name,
        url: c.url,
      })),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `contentscout-channels-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as {
        channels?: Array<{ channelId?: unknown; handle?: unknown }>
      }
      if (!Array.isArray(data?.channels)) throw new Error('bad backup')
      const channelIds = data.channels
        .map((c) => String(c?.channelId ?? ''))
        .filter((s) => s.startsWith('UC'))
      const handles = data.channels
        .map((c) => String(c?.handle ?? ''))
        .filter((s) => s.startsWith('@'))
      if (!channelIds.length && !handles.length) throw new Error('bad backup')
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
      : copy.indexChannels(filteredChannels.length, enabledInView)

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
        </div>
        <LocaleSwitch locale={locale} onChange={changeLocale} />
      </nav>

      <div className="stage">
        <header className="index-head">
          <p className="index-line">{indexLine}</p>
          <div className="index-actions">
            <input
              className="search api-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label={copy.apiKeyLabel}
              placeholder={copy.apiKeyPlaceholder}
              value={apiKey}
              title={apiKey.trim() ? copy.apiKeyLabel : copy.refreshNeedsKey}
              onChange={(e) => setApiKey(e.target.value)}
              onBlur={() => {
                void send({ type: 'settings:set', settings: { youtubeApiKey: apiKey.trim() } })
              }}
            />
            {tab === 'videos' ? (
              <>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={fetching || !meta?.enabledCount || !apiKey.trim()}
                  title={apiKey.trim() ? undefined : copy.refreshNeedsKey}
                  data-state={fetching ? 'loading' : undefined}
                  onClick={requestRefresh}
                >
                  {fetching ? copy.refreshing : copy.refresh}
                </button>
                <button
                  className="btn btn-ghost"
                  type="button"
                  disabled={scanning}
                  data-state={scanning ? 'loading' : undefined}
                  onClick={requestScan}
                >
                  {scanning ? copy.scanning : copy.scanSubs}
                </button>
              </>
            ) : (
              <>
                <button className="btn btn-ghost" type="button" onClick={() => setAll(true)}>
                  {copy.enableAll}
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => setAll(false)}>
                  {copy.disableAll}
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={fetching || !meta?.enabledCount || !apiKey.trim()}
                  title={apiKey.trim() ? undefined : copy.refreshNeedsKey}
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
              </>
            )}
            {fetching ? (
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
          <div className="filter-band">
            <div className="seg" role="group" aria-label={copy.dayFilterAria}>
              {DAY_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`seg-btn ${days === d ? 'is-active' : ''}`}
                  aria-pressed={days === d}
                  onClick={() => setDays(d)}
                >
                  {d === 0 ? copy.all : copy.dayShort(d)}
                </button>
              ))}
            </div>

            <div className="seg" role="group" aria-label={copy.sortAria}>
              {(
                [
                  ['velocity', copy.sortVelocity, copy.sortVelocityTitle],
                  ['views', copy.sortViews, copy.sortViewsTitle],
                  ['newest', copy.sortNewest, copy.sortNewestTitle],
                ] as const
              ).map(([id, label, title]) => (
                <button
                  key={id}
                  type="button"
                  className={`seg-btn ${sortMode === id ? 'is-active' : ''}`}
                  aria-pressed={sortMode === id}
                  onClick={() => setSortMode(id)}
                  title={title}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="seg" role="group" aria-label={copy.minViewsAria}>
              {MIN_VIEWS_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${minViews === n ? 'is-active' : ''}`}
                  aria-pressed={minViews === n}
                  onClick={() => setMinViews(n)}
                >
                  {minViewsLabel(n)}
                </button>
              ))}
            </div>

            <div className="seg" role="group" aria-label={copy.durMinAria}>
              {MIN_DURATION_PRESETS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`seg-btn ${minDur === s ? 'is-active' : ''}`}
                  aria-pressed={minDur === s}
                  onClick={() => setMinDur(s)}
                >
                  {s === 0 ? copy.all : copy.durMinLabel(s / 60)}
                </button>
              ))}
            </div>

            <div className="seg" role="group" aria-label={copy.durMaxAria}>
              {MAX_DURATION_PRESETS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`seg-btn ${maxDur === s ? 'is-active' : ''}`}
                  aria-pressed={maxDur === s}
                  onClick={() => setMaxDur(s)}
                >
                  {s === 0 ? copy.all : copy.durMaxLabel(s / 3600)}
                </button>
              ))}
            </div>

            <input
              className="search"
              placeholder={copy.searchVideos}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <label className="toggle">
              <input
                type="checkbox"
                checked={!hideShorts}
                onChange={(e) => setHideShorts(!e.target.checked)}
              />
              {copy.shorts}
            </label>
          </div>
        ) : (
          <div className="filter-band">
            <input
              className="search"
              placeholder={copy.searchChannels}
              value={channelSearch}
              onChange={(e) => setChannelSearch(e.target.value)}
            />
            <label className="toggle">
              <input
                type="checkbox"
                checked={showErrorsOnly}
                onChange={(e) => setShowErrorsOnly(e.target.checked)}
              />
              {copy.errorsOnly}
            </label>
            <button className="btn btn-secondary" type="button" onClick={() => setFiltered(true)}>
              {copy.enableVisible}
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => setFiltered(false)}>
              {copy.disableVisible}
            </button>
            <div className="seg" role="group" aria-label={copy.inactiveAria}>
              {[3, 6, 12].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`seg-btn ${inactiveMonths === m ? 'is-active' : ''}`}
                  aria-pressed={inactiveMonths === m}
                  onClick={() => setInactiveMonths(m)}
                >
                  {copy.inactiveMonthsLabel(m)}
                </button>
              ))}
            </div>
            <button className="btn btn-secondary" type="button" onClick={findInactive}>
              {copy.disableInactive}
            </button>
            <button className="btn btn-ghost" type="button" onClick={exportActive}>
              {copy.exportActive}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => importFileRef.current?.click()}
            >
              {copy.importActive}
            </button>
            <input
              ref={importFileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => void onImportFile(e)}
            />
          </div>
        )}

        <p className="status-line">
          <span>
            {copy.syncedPrefix}{' '}
            <strong>
              {formatLastUpdate(meta?.lastFullFeedSyncAt ?? meta?.lastPartialFeedSyncAt)}
            </strong>
            {' · '}
            {copy.refreshHint}
          </span>
          {apiKey.trim() && meta?.quotaRemaining != null ? (
            <span
              className="quota-chip"
              title={copy.quotaTitle(
                meta.quotaUsed ?? DAILY_QUOTA_UNITS - meta.quotaRemaining,
                meta.quotaRemaining,
                DAILY_QUOTA_UNITS,
              )}
            >
              {copy.quotaLabel(meta.quotaRemaining)}
            </span>
          ) : null}
          {(meta?.errorCount || lastErrorCount) > 0 ? (
            <span className="status-warn">
              {copy.errorsLabel} <strong>{meta?.errorCount ?? lastErrorCount}</strong>
            </span>
          ) : null}
        </p>

        {error ? <div className="notice error">{error}</div> : null}
        {scanStatus ? <div className="notice">{scanStatus}</div> : null}

        {(banner || fetching || lastErrorCount > 0) && (
          <div className={`notice ${fetching ? 'progress' : lastErrorCount > 0 ? 'error' : 'ok'}`}>
            <div className="notice-body">
              <div>
                {banner || (lastErrorCount > 0 ? copy.errorsBanner(lastErrorCount) : '')}
              </div>
              {fetching && progress ? (
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ transform: `scaleX(${pct / 100})` }}
                  />
                </div>
              ) : null}
            </div>
            <div className="notice-actions">
              {lastErrorCount > 0 && !fetching ? (
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled={!apiKey.trim()}
                  title={apiKey.trim() ? undefined : copy.refreshNeedsKey}
                  onClick={retryErrors}
                >
                  {copy.retryErrors(lastErrorCount)}
                </button>
              ) : null}
            </div>
          </div>
        )}

        {tab === 'videos' ? (
          loading ? (
            <div className="skeleton-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton" />
              ))}
            </div>
          ) : !meta?.channelCount ? (
            <div className="empty">
              <h2>{copy.emptyNoSubsTitle}</h2>
              <p>{copy.emptyNoSubsBody}</p>
              <button className="btn btn-primary" type="button" onClick={requestScan}>
                {copy.scanSubscriptions}
              </button>
            </div>
          ) : !meta.enabledCount ? (
            <div className="empty">
              <h2>{copy.emptyNoEnabledTitle}</h2>
              <p>{copy.emptyNoEnabledBody}</p>
              <button className="btn btn-primary" type="button" onClick={() => setTab('channels')}>
                {copy.goToChannels}
              </button>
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
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => {
                      setDays(0)
                      setMinViews(0)
                      setSearch('')
                    }}
                  >
                    {copy.showAllStored}
                  </button>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    disabled={!meta?.enabledCount || !apiKey.trim()}
                    title={apiKey.trim() ? undefined : copy.refreshNeedsKey}
                    onClick={requestRefresh}
                  >
                    {copy.refresh}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="catalogue">
              {videos.map((v) => {
                const vel = videoVelocity(v)
                return (
                  <a
                    key={v.videoId}
                    className="item"
                    href={`https://www.youtube.com/watch?v=${v.videoId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <div className="item-media">
                      <VideoThumb videoId={v.videoId} src={v.thumbnailUrl} />
                      {v.isShort ? <span className="mark short">{copy.shorts}</span> : null}
                      {v.durationSeconds != null && v.durationSeconds > 0 ? (
                        <span className="mark duration" title={copy.duration}>
                          {formatDuration(v.durationSeconds)}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className="item-drop"
                        title={copy.excludeChannelTitle}
                        aria-label={copy.excludeChannelAria(dedupeChannelName(v.channelName))}
                        onClick={(e) =>
                          disableChannelFromVideo(
                            v.channelId,
                            dedupeChannelName(v.channelName),
                            e,
                          )
                        }
                      >
                        <span className="check-box" aria-hidden>
                          ✓
                        </span>
                      </button>
                    </div>
                    <div className="item-body">
                      <h3 className="item-title">{v.title}</h3>
                      <div className="item-channel">{dedupeChannelName(v.channelName)}</div>
                      <div className="item-price">
                        {formatViews(v.viewCount)}
                        {sortMode === 'velocity' ? (
                          <>
                            {' · '}
                            <span className="heat" title={copy.viewsPerHour}>
                              {formatVelocity(vel)}
                            </span>
                          </>
                        ) : null}
                        {v.publishedAt > 0 ? (
                          <>
                            {' · '}
                            {formatRelativeTime(v.publishedAt)}
                          </>
                        ) : null}
                      </div>
                    </div>
                  </a>
                )
              })}
            </div>
          )
        ) : (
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
                {filteredChannels.map((c) => {
                  const st = statusLabel(c)
                  const secondary = channelSecondaryLabel(c)
                  const openUrl = c.handle
                    ? `https://www.youtube.com/${c.handle}`
                    : c.url || `https://www.youtube.com/channel/${c.channelId}`
                  return (
                    <div
                      key={c.channelId}
                      className={`channel-row ${c.enabled ? '' : 'off'} ${c.feedStatus === 'error' ? 'has-error' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={c.enabled}
                        onChange={() => toggleChannel(c)}
                        aria-label={copy.channelEnabledAria(c.name)}
                      />
                      <a
                        className="channel-avatar-link"
                        href={openUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={copy.openOnYoutube}
                      >
                        {c.avatarUrl ? (
                          <img
                            className="channel-avatar"
                            src={c.avatarUrl}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              ;(e.target as HTMLImageElement).style.display = 'none'
                              const sib = (e.target as HTMLImageElement).nextElementSibling
                              if (sib) (sib as HTMLElement).style.display = 'grid'
                            }}
                          />
                        ) : null}
                        <div
                          className="channel-avatar placeholder"
                          style={{ display: c.avatarUrl ? 'none' : 'grid' }}
                        >
                          {avatarLetter(c.name)}
                        </div>
                      </a>
                      <div className="channel-info">
                        <a className="channel-name" href={openUrl} target="_blank" rel="noreferrer">
                          {c.name}
                        </a>
                        <div className="channel-sub">{secondary}</div>
                        {c.feedStatus === 'error' && c.feedError ? (
                          <div className="channel-error" title={c.feedError}>
                            {c.feedError}
                          </div>
                        ) : null}
                      </div>
                      <span className={`channel-status ${st.cls}`}>{st.text}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        <footer className="colophon">{copy.colophon}</footer>
      </div>

      {excludeConfirm ? (
        <div
          className="confirm-backdrop"
          role="presentation"
          onClick={() => setExcludeConfirm(null)}
        >
          <div
            className="confirm-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exclude-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <p id="exclude-confirm-title" className="confirm-title">
              {excludeConfirm.kind === 'one' ? copy.excludeOneTitle : copy.excludeBulkTitle}
            </p>
            <p className="confirm-body">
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
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setExcludeConfirm(null)}
              >
                {copy.dismiss}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void confirmExclude()}>
                {copy.exclude}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {actionConfirm ? (
        <div
          className="confirm-backdrop"
          role="presentation"
          onClick={() => setActionConfirm(null)}
        >
          <div
            className="confirm-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="action-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <p id="action-confirm-title" className="confirm-title">
              {actionConfirm === 'scan'
                ? copy.confirmScanTitle
                : actionConfirm === 'import'
                  ? copy.importConfirmTitle
                  : copy.confirmRefreshTitle}
            </p>
            <p className="confirm-body">
              {actionConfirm === 'scan' ? (
                copy.confirmScanBody
              ) : actionConfirm === 'import' ? (
                copy.importConfirmBody(importPending?.enable ?? 0, importPending?.disable ?? 0)
              ) : (
                copy.confirmRefreshBody(meta?.enabledCount ?? 0)
              )}
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActionConfirm(null)}
              >
                {copy.dismiss}
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmAction}>
                {actionConfirm === 'scan'
                  ? copy.confirmScan
                  : actionConfirm === 'import'
                    ? copy.importActive
                    : copy.confirmRefresh}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
