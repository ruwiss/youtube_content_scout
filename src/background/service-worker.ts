import type { ExtensionMessage } from '../shared/messages'
import { CONTENT_VERSION, KEEPALIVE_PORT, PENDING_SCAN_KEY, URLS } from '../shared/constants'
import type { Channel, DayWindow, FetchMode, ScanProgress } from '../shared/types'
import { hydrateLocale, t } from '../shared/i18n'
import {
  getAllChannels,
  getAllVideos,
  getEnabledChannels,
  getMetaNumber,
  getSettings,
  readQuota,
  getVideosForEnabledChannels,
  mergeUpsertChannels,
  pruneChannelsNotIn,
  setAllChannelsEnabled,
  setChannelEnabled,
  setChannelsEnabled,
  setMeta,
  setSettings,
  healStoredPublishedAt,
  openDb,
} from '../db/schema'
import { effectivePublishedAt, filterAndSortVideos } from '../shared/filter-sort'
import { dedupeChannelName } from '../shared/channel-display'
import {
  decideFetchMode,
  requestFetchCancel,
  hydrateVideoDurations,
  repairPublishedAtFromRss,
  runVideoFetch,
} from './fetch-runner'


chrome.runtime.onInstalled.addListener(() => {
  void openDb()
  void mergePendingScanInBackground()
})

/** No popup — the toolbar button opens the dashboard directly. */
chrome.action.onClicked.addListener(() => {
  const url = chrome.runtime.getURL('src/dashboard/dashboard.html')
  void chrome.tabs.create({ url })
})

let scanRunning = false
let scanProgress: ScanProgress | undefined
let fetchRunning = false
let repairRunning = false
let hydrateRunning = false
let hydrateQueue: string[] = []
let scanTabId: number | undefined
let scanWatchdog: ReturnType<typeof setTimeout> | undefined

function clearScanWatchdog(): void {
  if (scanWatchdog) clearTimeout(scanWatchdog)
  scanWatchdog = undefined
}

function armScanWatchdog(): void {
  clearScanWatchdog()
  scanWatchdog = setTimeout(() => {
    void (async () => {
      if (!scanRunning) return
      console.info('[ContentScout] scan watchdog fired')
      const tabId = scanTabId
      scanRunning = false
      scanTabId = undefined
      clearScanWatchdog()
      if (tabId != null) {
        chrome.tabs.sendMessage(tabId, { type: 'extract:cancel' }).catch(() => {})
      }
      // The content script persists its result to storage before notifying
      // us. If that notification was lost or our handler stalled, finalize
      // straight from storage instead of giving up.
      try {
        const raw = await chrome.storage.local.get(PENDING_SCAN_KEY)
        const pending = raw?.[PENDING_SCAN_KEY] as { channels?: Channel[] } | undefined
        if (pending?.channels?.length) {
          console.info(
            '[ContentScout] watchdog: finalizing pending result,',
            pending.channels.length,
            'channels',
          )
          await handleExtractComplete(pending.channels, undefined, false)
          return
        }
      } catch {
        /* fall through */
      }
      const saved = await getAllChannels()
      if (saved.length > 0) {
        broadcast({ type: 'channels:complete', count: saved.length })
        return
      }
      broadcast({ type: 'channels:error', message: t().noChannelsFound })
    })()
  }, 90_000)
}

function broadcast(msg: ExtensionMessage): void {
  chrome.runtime.sendMessage(msg).catch(() => {})
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * IndexedDB writes must never hang forever — on this machine long Dexie
 * awaits have stalled the whole scan flow. Reject after `ms` so the caller
 * can surface an error instead of freezing the UI.
 */
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms)
    p.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

function waitForTab(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      chrome.tabs.onUpdated.removeListener(listener)
      resolve()
    }
    const listener = (id: number, info: { status?: string }) => {
      if (id === tabId && info.status === 'complete') done()
    }
    chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === 'complete') done()
    }).catch(() => done())
    chrome.tabs.onUpdated.addListener(listener)
    setTimeout(done, 20_000)
  })
}

/**
 * Ping the tab and return the content script version it runs, `''` when an
 * old script (no version in pong) answers, or `null` when nothing answers.
 */
async function pingTab(tabId: number): Promise<string | null> {
  for (let i = 0; i < 20; i++) {
    try {
      const res = (await chrome.tabs.sendMessage(tabId, { type: 'ping' })) as
        | { version?: string }
        | undefined
      return res?.version ?? ''
    } catch {
      await sleep(400)
    }
  }
  return null
}

/**
 * Make sure the tab runs the current content script. Reloads the tab when the
 * injected script is missing or stale (extension was reloaded while the tab
 * was already open — the #1 cause of "scan stuck at 0 channels").
 */
async function ensureFreshScript(tabId: number): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      try {
        await chrome.tabs.reload(tabId)
      } catch {
        return false
      }
      await waitForTab(tabId)
    } else {
      const tab = await chrome.tabs.get(tabId).catch(() => null)
      if (!tab) return false
      if (tab.status !== 'complete') await waitForTab(tabId)
    }
    await sleep(600)
    const version = await pingTab(tabId)
    console.info(`[ContentScout] tab ${tabId} script version:`, version, attempt === 0 ? '' : '(after reload)')
    if (version === CONTENT_VERSION) return true
  }
  return false
}

async function openChannelsTab(): Promise<number> {
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/feed/channels*' })
  const existing = tabs.find((tab) => tab.id && !tab.discarded)
  if (existing?.id) {
    await chrome.tabs.update(existing.id, { active: true })
    if (await ensureFreshScript(existing.id)) return existing.id
  }
  const tab = await chrome.tabs.create({ url: URLS.channelsFeed, active: true })
  if (!tab.id) throw new Error(t().tabOpenFailed)
  if (!(await ensureFreshScript(tab.id))) throw new Error(t().youtubeConnectFailed)
  return tab.id
}

async function startChannelScan(): Promise<void> {
  if (scanRunning) return
  scanRunning = true
  await hydrateLocale()
  scanProgress = { found: 0, status: t().openingPage }
  broadcast({ type: 'channels:progress', progress: scanProgress })

  try {
    const tabId = await openChannelsTab()
    scanTabId = tabId
    console.info('[ContentScout] scan: tab ready, id=' + tabId)
    scanProgress = { found: 0, status: t().loadingChannels }
    broadcast({ type: 'channels:progress', progress: scanProgress })
    await chrome.tabs.sendMessage(tabId, { type: 'extract:start' })
    console.info('[ContentScout] scan: extract:start sent')
    armScanWatchdog()
  } catch (e) {
    console.error('[ContentScout] scan failed', e)
    scanRunning = false
    clearScanWatchdog()
    scanTabId = undefined
    const message = e instanceof Error ? e.message : String(e)
    broadcast({ type: 'channels:error', message })
  }
}

async function handleExtractProgress(
  progress: ScanProgress,
  batch?: Channel[],
): Promise<void> {
  console.info('[ContentScout] progress:', progress.status)
  scanProgress = progress
  armScanWatchdog()
  if (batch?.length) {
    await withTimeout(mergeUpsertChannels(batch), 20_000, 'merge progress batch')
  }
  broadcast({ type: 'channels:progress', progress, channels: batch })
}

async function handleExtractComplete(
  channels: Channel[] | undefined,
  channelIds?: string[],
  exhaustive?: boolean,
): Promise<void> {
  console.info('[ContentScout] extract:complete received,', channels?.length ?? 0, 'channels')
  if (channels?.length) {
    await withTimeout(mergeUpsertChannels(channels), 20_000, 'merge complete')
  }
  console.info('[ContentScout] extract:complete merged')
  try {
    await chrome.storage.local.remove(PENDING_SCAN_KEY)
  } catch {
    /* ignore */
  }
  const ids = channelIds?.length ? channelIds : (channels ?? []).map((c) => c.channelId)
  if (exhaustive && ids.length > 0) {
    await withTimeout(pruneChannelsNotIn(ids), 20_000, 'prune channels')
  }
  const count = ids.length || (await getAllChannels()).length
  await setMeta('lastChannelScanAt', Date.now())
  scanRunning = false
  scanTabId = undefined
  clearScanWatchdog()
  scanProgress = { found: count, status: t().done }
  console.info('[ContentScout] broadcast channels:complete, count=', count)
  broadcast({ type: 'channels:complete', count })
}

async function handleExtractError(message: string): Promise<void> {
  scanRunning = false
  clearScanWatchdog()
  broadcast({ type: 'channels:error', message })
}

/**
 * The content script writes scan results to chrome.storage before notifying
 * us, so a result survives the service worker being killed or a lost
 * message. Merge any leftover result into IndexedDB in the background —
 * never block the scan start on it.
 */
async function mergePendingScanInBackground(): Promise<void> {
  try {
    const raw = await withTimeout(
      chrome.storage.local.get(PENDING_SCAN_KEY),
      10_000,
      'read pending scan',
    )
    const pending = raw?.[PENDING_SCAN_KEY] as { channels?: Channel[] } | undefined
    if (!pending?.channels?.length) return
    console.info('[ContentScout] merging pending scan result:', pending.channels.length)
    await withTimeout(mergeUpsertChannels(pending.channels), 20_000, 'merge pending scan')
    await chrome.storage.local.remove(PENDING_SCAN_KEY)
    console.info('[ContentScout] pending scan result merged')
  } catch (e) {
    console.error('[ContentScout] pending scan merge failed', e)
  }
}

void mergePendingScanInBackground()

async function startVideoFetch(opts: {
  mode?: FetchMode
  days?: DayWindow
  force?: boolean
  retryErrors?: boolean
}): Promise<void> {
  if (fetchRunning) return
  fetchRunning = true

  try {
    const settings = await getSettings()
    const days = opts.days ?? settings.defaultDays
    const enabled = await getEnabledChannels()
    const videos = await getVideosForEnabledChannels()
    const stale = enabled.filter(
      (c) => !c.feedFetchedAt || c.feedStatus === 'error' || c.feedStatus === 'pending',
    ).length

    const mode =
      opts.mode ??
      decideFetchMode(enabled.length, videos.length, stale, {
        force: opts.force,
        retryErrors: opts.retryErrors,
      })

    if (mode === 'cache-only') {
      broadcast({
        type: 'videos:complete',
        videos,
        fromCache: true,
        progress: {
          completed: enabled.length,
          total: enabled.length,
          errors: 0,
          mode,
        },
      })
      return
    }

    const result = await runVideoFetch(mode, days, (p) => {
      broadcast({ type: 'videos:progress', progress: p })
    })

    broadcast({
      type: 'videos:complete',
      videos: result.videos,
      fromCache: result.fromCache,
      progress: result.progress,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    broadcast({ type: 'videos:error', message })
  } finally {
    fetchRunning = false
  }
}

async function buildMeta() {
  const channels = await getAllChannels()
  const videos = await getVideosForEnabledChannels()
  const enabled = channels.filter((c) => c.enabled)
  const quota = await readQuota()
  return {
    lastChannelScanAt: await getMetaNumber('lastChannelScanAt'),
    lastFullFeedSyncAt: await getMetaNumber('lastFullFeedSyncAt'),
    lastPartialFeedSyncAt: await getMetaNumber('lastPartialFeedSyncAt'),
    channelCount: channels.length,
    enabledCount: enabled.length,
    errorCount: enabled.filter((c) => c.feedStatus === 'error').length,
    videoCount: videos.length,
    quotaUsed: quota.used,
    quotaRemaining: quota.remaining,
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId !== scanTabId || !scanRunning) return
  scanRunning = false
  scanTabId = undefined
  clearScanWatchdog()
  void getAllChannels().then((saved) => {
    if (saved.length > 0) {
      broadcast({ type: 'channels:complete', count: saved.length })
      return
    }
    broadcast({ type: 'channels:error', message: t().noChannelsFound })
  })
})

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === KEEPALIVE_PORT) {
    port.onDisconnect.addListener(() => {
      /* keepalive */
    })
  }
})

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  void (async () => {
    try {
      await hydrateLocale()
      switch (message.type) {
        case 'dashboard:open': {
          const url = chrome.runtime.getURL('src/dashboard/dashboard.html')
          await chrome.tabs.create({ url })
          sendResponse({ ok: true })
          break
        }
        case 'channels:scan': {
          void mergePendingScanInBackground()
          await startChannelScan()
          sendResponse({ ok: true })
          break
        }
        case 'channels:cancel': {
          if (scanTabId != null) {
            try {
              await chrome.tabs.sendMessage(scanTabId, { type: 'extract:cancel' })
            } catch {
              /* ignore */
            }
          }
          scanRunning = false
          clearScanWatchdog()
          sendResponse({ ok: true })
          break
        }
        case 'channels:status': {
          if (!scanRunning) void mergePendingScanInBackground()
          sendResponse({
            type: 'channels:status:reply',
            running: scanRunning,
            progress: scanProgress,
          } satisfies ExtensionMessage)
          break
        }
        case 'channels:list': {
          sendResponse({
            type: 'channels:list:reply',
            channels: await getAllChannels(),
          } satisfies ExtensionMessage)
          break
        }
        case 'channels:setEnabled': {
          const channel = await setChannelEnabled(message.channelId, message.enabled)
          if (!channel) throw new Error(t().channelNotFound)
          sendResponse({ type: 'channels:setEnabled:reply', channel } satisfies ExtensionMessage)
          break
        }
        case 'channels:setEnabledBulk': {
          const updated = await setChannelsEnabled(message.channelIds, message.enabled)
          sendResponse({
            type: 'channels:setEnabledBulk:reply',
            updated,
          } satisfies ExtensionMessage)
          break
        }
        case 'channels:setAllEnabled': {
          const updated = await setAllChannelsEnabled(message.enabled)
          sendResponse({
            type: 'channels:setAllEnabled:reply',
            updated,
          } satisfies ExtensionMessage)
          break
        }
        case 'channels:inactive': {
          const months = Math.max(1, message.months || 6)
          const cutoff = Date.now() - months * 30 * 24 * 60 * 60 * 1000
          const channels = await getAllChannels()
          const videos = await getAllVideos()
          const latest = new Map<string, number>()
          for (const v of videos) {
            const p = effectivePublishedAt(v)
            if (!p) continue
            if (p > (latest.get(v.channelId) ?? 0)) latest.set(v.channelId, p)
          }
          const inactiveIds: string[] = []
          let unknownCount = 0
          for (const c of channels) {
            if (!c.enabled) continue
            const last =
              latest.get(c.channelId) ?? (c.handle ? latest.get(c.handle) : undefined)
            if (last == null) {
              unknownCount++
              continue
            }
            if (last < cutoff) inactiveIds.push(c.channelId)
          }
          sendResponse({
            type: 'channels:inactive:reply',
            channelIds: inactiveIds,
            unknownCount,
          } satisfies ExtensionMessage)
          break
        }
        case 'channels:importApply': {
          const idSet = new Set(message.channelIds)
          const handleSet = new Set(message.handles.map((h) => h.toLowerCase()))
          const all = await getAllChannels()
          const matchIds = all
            .filter(
              (c) =>
                idSet.has(c.channelId) || (c.handle && handleSet.has(c.handle.toLowerCase())),
            )
            .map((c) => c.channelId)
          await setAllChannelsEnabled(false)
          if (matchIds.length) await setChannelsEnabled(matchIds, true)
          sendResponse({
            type: 'channels:importApply:reply',
            matched: matchIds.length,
            total: all.length,
          } satisfies ExtensionMessage)
          break
        }
        case 'extract:progress': {
          await handleExtractProgress(message.progress, message.batch)
          sendResponse({ ok: true })
          break
        }
        case 'extract:complete': {
          await handleExtractComplete(message.channels, message.channelIds, message.exhaustive)
          sendResponse({ ok: true })
          break
        }
        case 'extract:error': {
          await handleExtractError(message.message)
          sendResponse({ ok: true })
          break
        }
        case 'videos:fetch': {
          void startVideoFetch({
            mode: message.mode,
            days: message.days,
            force: message.force,
            retryErrors: message.retryErrors,
          })
          sendResponse({ ok: true })
          break
        }
        case 'videos:cancel': {
          requestFetchCancel()
          sendResponse({ ok: true })
          break
        }
        case 'videos:repairDates': {
          if (repairRunning) {
            sendResponse({ ok: true, running: true })
            break
          }
          repairRunning = true
          try {
            await healStoredPublishedAt()
            const updated = await repairPublishedAtFromRss()
            broadcast({ type: 'videos:datesRepaired', updated })
            sendResponse({ ok: true, updated })
          } catch (e) {
            broadcast({
              type: 'videos:error',
              message: e instanceof Error ? e.message : String(e),
            })
            sendResponse({ error: e instanceof Error ? e.message : String(e) })
          } finally {
            repairRunning = false
          }
          break
        }
        case 'videos:hydrateDurations': {
          hydrateQueue.push(...message.videoIds)
          sendResponse({ ok: true, queued: message.videoIds.length })
          if (hydrateRunning) break
          hydrateRunning = true
          void (async () => {
            try {
              while (hydrateQueue.length) {
                const batch = [...new Set(hydrateQueue.splice(0, 40))]
                const updated = await hydrateVideoDurations(batch)
                broadcast({ type: 'videos:durationsUpdated', updated })
              }
            } finally {
              hydrateRunning = false
            }
          })()
          break
        }
        case 'videos:query': {
          await healStoredPublishedAt()
          const all = await getVideosForEnabledChannels()
          const settings = await getSettings()
          const inWindow = filterAndSortVideos(all, {
            days: message.days,
            hideShorts: false,
            sort: 'newest',
            minViews: 0,
          })
          const videos = filterAndSortVideos(all, {
            days: message.days,
            hideShorts: message.hideShorts,
            search: message.search,
            sort: message.sort ?? settings.sortMode ?? 'velocity',
            minViews: message.minViews ?? settings.minViews ?? 0,
            minVelocity: message.minVelocity ?? settings.minVelocity ?? 0,
            minDurationSec: message.minDurationSec ?? settings.minDurationSec ?? 0,
            maxDurationSec: message.maxDurationSec ?? settings.maxDurationSec ?? 0,
          }).map((v) => ({
            ...v,
            publishedAt: effectivePublishedAt(v),
            channelName: dedupeChannelName(v.channelName),
          }))
          const meta = await buildMeta()
          sendResponse({
            type: 'videos:query:reply',
            videos,
            meta,
            fromCache: true,
            storedCount: all.length,
            inWindowCount: inWindow.length,
          } satisfies ExtensionMessage)
          break
        }
        case 'meta:get': {
          sendResponse({
            type: 'meta:get:reply',
            meta: await buildMeta(),
          } satisfies ExtensionMessage)
          break
        }
        case 'settings:get': {
          sendResponse({
            type: 'settings:get:reply',
            settings: await getSettings(),
          } satisfies ExtensionMessage)
          break
        }
        case 'settings:set': {
          const settings = await setSettings(message.settings)
          sendResponse({ type: 'settings:set:reply', settings } satisfies ExtensionMessage)
          break
        }
        default:
          sendResponse({ ok: false })
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e)
      if (
        message.type === 'channels:scan' ||
        message.type.startsWith('extract:')
      ) {
        broadcast({ type: 'channels:error', message: errorMessage })
      }
      sendResponse({ error: errorMessage })
    }
  })()
  return true
})
