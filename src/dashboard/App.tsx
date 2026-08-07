import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type {
  Channel,
  DayWindow,
  FetchProgress,
  MetaInfo,
  SortMode,
  Video,
} from '../shared/types'
import { DAY_OPTIONS, MIN_VIEWS_PRESETS } from '../shared/constants'
import {
  formatDuration,
  formatLastUpdate,
  formatRelativeTime,
  formatViews,
} from '../shared/format'
import { formatVelocity, videoVelocity } from '../shared/filter-sort'
import {
  avatarLetter,
  channelSecondaryLabel,
  dedupeChannelName,
} from '../shared/channel-display'
import logoUrl from '../../public/icons/icon128.png'
import { VideoThumb } from './VideoThumb'

function send<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>
}

type Tab = 'videos' | 'channels'

function statusLabel(c: Channel): { text: string; cls: string } {
  if (!c.enabled) return { text: 'kapalı', cls: 'pending' }
  if (c.feedStatus === 'ok') return { text: 'ok', cls: 'ok' }
  if (c.feedStatus === 'error') return { text: 'hata', cls: 'error' }
  return { text: 'bekliyor', cls: 'pending' }
}

function minViewsLabel(n: number): string {
  if (n <= 0) return 'Tümü'
  if (n >= 1_000_000) return `${n / 1_000_000}Mn+`
  if (n >= 1_000) return `${n / 1_000}B+`
  return `${n}+`
}

export function App() {
  const [tab, setTab] = useState<Tab>('videos')
  const [days, setDays] = useState<DayWindow>(3)
  const [hideShorts, setHideShorts] = useState(true)
  const [sortMode, setSortMode] = useState<SortMode>('velocity')
  const [minViews, setMinViews] = useState(0)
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
  /** Pending exclude confirm: single channel or bulk */
  const [excludeConfirm, setExcludeConfirm] = useState<
    | { kind: 'one'; channelId: string; name: string; fromVideo?: boolean }
    | { kind: 'bulk'; ids: string[]; label: string }
    | null
  >(null)

  const loadQuery = useCallback(
    async (
      d: DayWindow,
      shortsHidden: boolean,
      q: string,
      sort: SortMode,
      minV: number,
    ) => {
      const res = (await send({
        type: 'videos:query',
        days: d,
        hideShorts: shortsHidden,
        search: q,
        sort,
        minViews: minV,
      })) as ExtensionMessage

      if (res?.type === 'videos:query:reply') {
        setVideos(res.videos)
        setMeta(res.meta)
        setLastErrorCount(res.meta.errorCount)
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
      const settingsRes = (await send({ type: 'settings:get' })) as ExtensionMessage
      let d: DayWindow = 3
      let shorts = true
      let sort: SortMode = 'velocity'
      let minV = 0
      if (settingsRes?.type === 'settings:get:reply') {
        d = settingsRes.settings.defaultDays
        shorts = settingsRes.settings.hideShorts
        sort = settingsRes.settings.sortMode ?? 'velocity'
        minV = settingsRes.settings.minViews ?? 0
        if (!cancelled) {
          setDays(d)
          setHideShorts(shorts)
          setSortMode(sort)
          setMinViews(minV)
        }
      }
      if (!cancelled) {
        await loadQuery(d, shorts, '', sort, minV)
        await loadChannels()
      }
      await send({ type: 'videos:fetch' })
    })()
    return () => {
      cancelled = true
    }
  }, [loadQuery, loadChannels])

  useEffect(() => {
    void loadQuery(days, hideShorts, search, sortMode, minViews)
    void send({
      type: 'settings:set',
      settings: {
        defaultDays: days,
        hideShorts,
        sortMode,
        minViews,
      },
    })
  }, [days, hideShorts, search, sortMode, minViews, loadQuery])

  useEffect(() => {
    if (tab === 'channels') void loadChannels()
  }, [tab, loadChannels])

  useEffect(() => {
    const listener = (msg: ExtensionMessage) => {
      if (msg.type === 'videos:progress') {
        setFetching(true)
        setProgress(msg.progress)
        const label =
          msg.progress.mode === 'errors-only'
            ? 'Hatalar yeniden deneniyor'
            : msg.progress.mode === 'stale-only'
              ? 'Bayat kanallar'
              : 'Senkron'
        setBanner(
          `${label}… ${msg.progress.completed}/${msg.progress.total}` +
            (msg.progress.concurrency ? ` · ×${msg.progress.concurrency}` : '') +
            (msg.progress.currentChannel ? ` · ${msg.progress.currentChannel}` : ''),
        )
      }
      if (msg.type === 'videos:complete') {
        setFetching(false)
        setProgress(msg.progress)
        setLastErrorCount(msg.progress.errors)
        setBanner(
          msg.fromCache
            ? 'Önbellekten yüklendi (1 sa cache)'
            : `Tamam · ${msg.progress.errors ? msg.progress.errors + ' hata · ' : ''}${msg.progress.completed} işlendi`,
        )
        void loadQuery(days, hideShorts, search, sortMode, minViews)
        void loadChannels()
      }
      if (msg.type === 'videos:error') {
        setFetching(false)
        setError(msg.message)
      }
      if (msg.type === 'channels:progress') {
        setScanning(true)
        setScanStatus(msg.progress.status)
      }
      if (msg.type === 'channels:complete') {
        setScanning(false)
        setScanStatus(`${msg.count} kanal kaydedildi`)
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
  }, [loadQuery, loadChannels, days, hideShorts, search, sortMode, minViews])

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
      return a.name.localeCompare(b.name, 'tr')
    })
    return list
  }, [channels, channelSearch, showErrorsOnly])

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
      void loadQuery(days, hideShorts, search, sortMode, minViews)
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
      void loadQuery(days, hideShorts, search, sortMode, minViews)
    }
  }

  const toggleChannel = (c: Channel) => {
    if (c.enabled) {
      setExcludeConfirm({ kind: 'one', channelId: c.channelId, name: c.name })
      return
    }
    void applyEnableChannel(c.channelId)
  }

  /** Uncheck from video card — ask first */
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
        label: `tüm kanallar (${channels.length})`,
      })
      return
    }
    void (async () => {
      await send({ type: 'channels:setAllEnabled', enabled: true })
      await loadChannels()
      await loadQuery(days, hideShorts, search, sortMode, minViews)
    })()
  }

  const setFiltered = (enabled: boolean) => {
    const ids = filteredChannels.map((c) => c.channelId)
    if (!enabled) {
      setExcludeConfirm({
        kind: 'bulk',
        ids,
        label: `görünen ${ids.length} kanal`,
      })
      return
    }
    void (async () => {
      await send({ type: 'channels:setEnabledBulk', channelIds: ids, enabled: true })
      await loadChannels()
      await loadQuery(days, hideShorts, search, sortMode, minViews)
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
    await loadQuery(days, hideShorts, search, sortMode, minViews)
  }

  const retryErrors = () => {
    setError('')
    void send({ type: 'videos:fetch', retryErrors: true, days })
  }

  return (
    <div className="app">
      <header className="shell-top">
        <div className="brand-row">
          <div className="brand">
            <img className="brand-logo" src={logoUrl} alt="" width={44} height={44} />
            <div>
              <h1>Hot Subs</h1>
              <p>Uygun kanallarda tutmaya başlayan içerikler</p>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Bölüm">
            <button
              type="button"
              className={`nav-tab ${tab === 'videos' ? 'active' : ''}`}
              onClick={() => setTab('videos')}
            >
              Videolar
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'channels' ? 'active' : ''}`}
              onClick={() => setTab('channels')}
            >
              Kanallar
              {meta ? ` (${meta.enabledCount}/${meta.channelCount})` : ''}
            </button>
          </nav>
        </div>

        {tab === 'videos' ? (
          <div className="toolbar">
            <div className="chip-group" role="group" aria-label="Gün filtresi">
              {DAY_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`chip ${days === d ? 'active' : ''}`}
                  onClick={() => setDays(d)}
                >
                  {d}g
                </button>
              ))}
            </div>

            <div className="chip-group" role="group" aria-label="Sıralama">
              {(
                [
                  ['velocity', 'Hız'],
                  ['views', 'İzlenme'],
                  ['newest', 'Yeni'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`chip ${sortMode === id ? 'active' : ''}`}
                  onClick={() => setSortMode(id)}
                  title={
                    id === 'velocity'
                      ? 'İzlenme / saat — tutmaya başlayanlar'
                      : id === 'views'
                        ? 'Toplam izlenme'
                        : 'En yeni önce'
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="chip-group" role="group" aria-label="Min izlenme">
              {MIN_VIEWS_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`chip ${minViews === n ? 'active' : ''}`}
                  onClick={() => setMinViews(n)}
                >
                  {minViewsLabel(n)}
                </button>
              ))}
            </div>

            <input
              className="search"
              placeholder="Video veya kanal ara…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <label className="toggle">
              <input
                type="checkbox"
                checked={!hideShorts}
                onChange={(e) => setHideShorts(!e.target.checked)}
              />
              Shorts
            </label>

            <button
              className="btn btn-secondary"
              type="button"
              disabled={scanning}
              onClick={() => {
                setError('')
                void send({ type: 'channels:scan' })
              }}
            >
              {scanning ? 'Taranıyor…' : 'Abonelik tara'}
            </button>

            <button
              className="btn btn-primary"
              type="button"
              disabled={fetching || !meta?.enabledCount}
              onClick={() => {
                if (
                  meta &&
                  meta.enabledCount > 80 &&
                  !confirm(`${meta.enabledCount} aktif kanal yenilenecek. Devam?`)
                ) {
                  return
                }
                setError('')
                void send({ type: 'videos:fetch', force: true, days })
              }}
            >
              {fetching ? 'Güncelleniyor…' : 'Yenile'}
            </button>
          </div>
        ) : (
          <div className="toolbar channels-toolbar">
            <input
              className="search"
              placeholder="Kanal adı veya @handle ara…"
              value={channelSearch}
              onChange={(e) => setChannelSearch(e.target.value)}
            />
            <label className="toggle">
              <input
                type="checkbox"
                checked={showErrorsOnly}
                onChange={(e) => setShowErrorsOnly(e.target.checked)}
              />
              Sadece hatalar
            </label>
            <button className="btn btn-secondary" type="button" onClick={() => setFiltered(true)}>
              Görünenleri aç
            </button>
            <button className="btn btn-secondary" type="button" onClick={() => setFiltered(false)}>
              Görünenleri kapat
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setAll(true)}>
              Tümünü aç
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setAll(false)}>
              Tümünü kapat
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={fetching || !meta?.enabledCount}
              onClick={() => void send({ type: 'videos:fetch', mode: 'stale-only', days })}
            >
              Aktifleri senkronla
            </button>
          </div>
        )}
      </header>

      <div className="meta-bar">
        <span className="stat-pill">
          Aktif <strong>{meta?.enabledCount ?? 0}</strong> / {meta?.channelCount ?? 0}
        </span>
        <span className="stat-pill">
          Video <strong>{videos.length}</strong>
        </span>
        {(meta?.errorCount || lastErrorCount) > 0 ? (
          <span className="stat-pill warn">
            Hata <strong>{meta?.errorCount ?? lastErrorCount}</strong>
          </span>
        ) : null}
        <span>
          Cache <strong>1 sa</strong> · Senkron{' '}
          <strong>
            {formatLastUpdate(meta?.lastFullFeedSyncAt ?? meta?.lastPartialFeedSyncAt)}
          </strong>
        </span>
        {fetching ? (
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => void send({ type: 'videos:cancel' })}
          >
            İptal
          </button>
        ) : null}
      </div>

      {error ? <div className="banner error">{error}</div> : null}
      {scanStatus ? <div className="banner">{scanStatus}</div> : null}

      {(banner || fetching || lastErrorCount > 0) && (
        <div className={`banner ${fetching ? 'progress' : lastErrorCount > 0 ? 'error' : 'ok'}`}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>
              {banner ||
                (lastErrorCount > 0
                  ? `${lastErrorCount} kanalda hata — yeniden dene veya abonelik taramasını tekrarla`
                  : '')}
            </div>
            {fetching && progress ? (
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
            ) : null}
          </div>
          <div className="banner-actions">
            {lastErrorCount > 0 && !fetching ? (
              <button className="btn btn-primary" type="button" onClick={retryErrors}>
                Hataları yeniden dene ({lastErrorCount})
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
            <h2>Henüz abonelik yok</h2>
            <p>
              YouTube’da giriş yap → abonelikleri tara → Kanallar’dan istemediklerini kapat.
              Videoda hover ile ✓ kutusunu boşaltarak da kanalı listeden çıkarabilirsin.
            </p>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => void send({ type: 'channels:scan' })}
            >
              Abonelikleri tara
            </button>
          </div>
        ) : !meta.enabledCount ? (
          <div className="empty">
            <h2>Aktif kanal seçilmedi</h2>
            <p>Kanallar sekmesinden senkronlamak istediğin kanalları işaretle.</p>
            <button className="btn btn-primary" type="button" onClick={() => setTab('channels')}>
              Kanallara git
            </button>
          </div>
        ) : videos.length === 0 ? (
          <div className="empty">
            <h2>Bu filtrede video yok</h2>
            <p>
              {fetching
                ? 'Senkron sürüyor…'
                : 'Gün aralığını genişlet, min izlenmeyi düşür veya “Hız / İzlenme” sıralamasını dene.'}
            </p>
          </div>
        ) : (
          <div className="grid">
            {videos.map((v) => {
              const vel = videoVelocity(v)
              return (
                <a
                  key={v.videoId}
                  className="card"
                  href={`https://www.youtube.com/watch?v=${v.videoId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <div className="thumb-wrap">
                    <VideoThumb videoId={v.videoId} src={v.thumbnailUrl} />
                    <span className="badge">{formatViews(v.viewCount)}</span>
                    {sortMode === 'velocity' ? (
                      <span className="badge velocity" title="İzlenme / saat">
                        {formatVelocity(vel)}
                      </span>
                    ) : null}
                    {v.isShort ? <span className="badge short">Shorts</span> : null}
                    {v.durationSeconds != null && v.durationSeconds > 0 ? (
                      <span className="badge duration" title="Süre">
                        {formatDuration(v.durationSeconds)}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className="card-channel-check"
                      title="Bu kanalı listeden ve senkrondan çıkar"
                      aria-label={`${dedupeChannelName(v.channelName)} kanalını kapat`}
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
                  <div className="card-body">
                    <h3 className="card-title">{v.title}</h3>
                    <div className="card-channel">{dedupeChannelName(v.channelName)}</div>
                    <div className="card-meta">
                      {formatRelativeTime(v.publishedAt)}
                      {sortMode === 'velocity' ? ` · ${formatVelocity(vel)}` : ''}
                    </div>
                  </div>
                </a>
              )
            })}
          </div>
        )
      ) : (
        <div className="channels-panel">
          <div className="meta-bar">
            <span>
              Listelenen <strong>{filteredChannels.length}</strong> · açık{' '}
              <strong>{enabledInView}</strong>
            </span>
            <span className="stat-pill">
              Kapalı kanallar senkronlanmaz ve videolarda görünmez
            </span>
          </div>

          {!channels.length ? (
            <div className="empty">
              <h2>Kanal listesi boş</h2>
              <p>Önce abonelik taraması yap. Handle hataları için taramayı yenile.</p>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => void send({ type: 'channels:scan' })}
              >
                Tara
              </button>
            </div>
          ) : filteredChannels.length === 0 ? (
            <div className="empty">
              <h2>Sonuç yok</h2>
              <p>Arama / “Sadece hatalar” filtresini gevşet.</p>
            </div>
          ) : (
            <div className="channel-list">
              {filteredChannels.map((c) => {
                const st = statusLabel(c)
                const secondary = channelSecondaryLabel(c)
                const openUrl =
                  c.handle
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
                      aria-label={`${c.name} aktif`}
                    />
                    <a
                      className="channel-avatar-link"
                      href={openUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="YouTube’da aç"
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
                    <div className="channel-info" style={{ minWidth: 0 }}>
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
              {excludeConfirm.kind === 'one'
                ? 'Bu kanalı hariç tutmak istediğine emin misin?'
                : 'Bu kanalları hariç tutmak istediğine emin misin?'}
            </p>
            <p className="confirm-body">
              {excludeConfirm.kind === 'one' ? (
                <>
                  <strong>{excludeConfirm.name}</strong> listeden ve senkrondan çıkarılacak.
                  İstediğin zaman Kanallar sekmesinden tekrar açabilirsin.
                </>
              ) : (
                <>
                  <strong>{excludeConfirm.label}</strong> kapatılacak; videoları listede
                  görünmez ve senkronlanmaz.
                </>
              )}
            </p>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setExcludeConfirm(null)}
              >
                Vazgeç
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void confirmExclude()}>
                Hariç tut
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
