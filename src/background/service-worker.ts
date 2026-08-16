import type { ExtensionMessage } from '../shared/messages'
import { KEEPALIVE_PORT, URLS } from '../shared/constants'
import type { Channel, DayWindow, FetchMode, ScanProgress } from '../shared/types'
import { hydrateLocale, t } from '../shared/i18n'
import {
  getAllChannels,
  getEnabledChannels,
  getMetaNumber,
  getSettings,
  getVideosForEnabledChannels,
  replaceChannels,
  setAllChannelsEnabled,
  setChannelEnabled,
  setChannelsEnabled,
  setMeta,
  setSettings,
  healStoredPublishedAt,
  upsertChannels,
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

let scanRunning = false
let scanProgress: ScanProgress | undefined
let fetchRunning = false
let repairRunning = false
let hydrateRunning = false
let hydrateQueue: string[] = []
let scanTabId: number | undefined

function broadcast(msg: ExtensionMessage): void {
  chrome.runtime.sendMessage(msg).catch(() => {})
}

async function openChannelsTab(): Promise<number> {
  const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/feed/channels*' })
  if (tabs[0]?.id) {
    await chrome.tabs.update(tabs[0].id, { active: true })
    return tabs[0].id
  }
  const tab = await chrome.tabs.create({ url: URLS.channelsFeed, active: true })
  if (!tab.id) throw new Error(t().tabOpenFailed)
  return tab.id
}

function waitTabComplete(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      chrome.tabs.onUpdated.removeListener(listener)
      resolve()
    }
    const listener = (id: number, info: { status?: string }) => {
      if (id === tabId && info.status === 'complete') done()
    }
    chrome.tabs.get(tabId).then((t) => {
      if (t.status === 'complete') done()
      else chrome.tabs.onUpdated.addListener(listener)
    })
    setTimeout(done, 15_000)
  })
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
    await waitTabComplete(tabId)
    await chrome.tabs.update(tabId, { url: URLS.channelsFeed })
    await waitTabComplete(tabId)

    let ok = false
    for (let i = 0; i < 8; i++) {
      try {
        await chrome.tabs.sendMessage(tabId, { type: 'ping' })
        ok = true
        break
      } catch {
        await new Promise((r) => setTimeout(r, 500))
      }
    }
    if (!ok) {
      await chrome.tabs.reload(tabId)
      await waitTabComplete(tabId)
      await new Promise((r) => setTimeout(r, 1000))
      try {
        await chrome.tabs.sendMessage(tabId, { type: 'ping' })
        ok = true
      } catch {
        throw new Error(t().youtubeConnectFailed)
      }
    }

    await chrome.tabs.sendMessage(tabId, { type: 'extract:start' })
  } catch (e) {
    scanRunning = false
    const message = e instanceof Error ? e.message : String(e)
    broadcast({ type: 'channels:error', message })
  }
}

async function handleExtractProgress(
  progress: ScanProgress,
  batch?: Channel[],
): Promise<void> {
  scanProgress = progress
  if (batch?.length) {
    await upsertChannels(batch.map((c) => ({ ...c, enabled: c.enabled !== false })))
  }
  broadcast({ type: 'channels:progress', progress, channels: batch })
}

async function handleExtractComplete(channels: Channel[]): Promise<void> {
  await replaceChannels(channels.map((c) => ({ ...c, enabled: c.enabled !== false })))
  await setMeta('lastChannelScanAt', Date.now())
  scanRunning = false
  scanProgress = { found: channels.length, status: t().done }
  broadcast({ type: 'channels:complete', count: channels.length })
}

async function handleExtractError(message: string): Promise<void> {
  scanRunning = false
  broadcast({ type: 'channels:error', message })
}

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
  return {
    lastChannelScanAt: await getMetaNumber('lastChannelScanAt'),
    lastFullFeedSyncAt: await getMetaNumber('lastFullFeedSyncAt'),
    lastPartialFeedSyncAt: await getMetaNumber('lastPartialFeedSyncAt'),
    channelCount: channels.length,
    enabledCount: enabled.length,
    errorCount: enabled.filter((c) => c.feedStatus === 'error').length,
    videoCount: videos.length,
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === KEEPALIVE_PORT) {
    port.onDisconnect.addListener(() => {
      /* keepalive */
    })
  }
})

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  void (async () => {
    await hydrateLocale()
    try {
      switch (message.type) {
        case 'dashboard:open': {
          const url = chrome.runtime.getURL('src/dashboard/dashboard.html')
          await chrome.tabs.create({ url })
          sendResponse({ ok: true })
          break
        }
        case 'channels:scan': {
          void startChannelScan()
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
          sendResponse({ ok: true })
          break
        }
        case 'channels:status': {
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
        case 'extract:progress': {
          await handleExtractProgress(message.progress, message.batch)
          sendResponse({ ok: true })
          break
        }
        case 'extract:complete': {
          await handleExtractComplete(message.channels)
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
      sendResponse({ error: e instanceof Error ? e.message : String(e) })
    }
  })()
  return true
})
