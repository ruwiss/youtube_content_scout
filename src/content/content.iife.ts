import type { ExtensionMessage } from '../shared/messages'
import { CONTENT_VERSION, KEEPALIVE_PORT, PENDING_SCAN_KEY } from '../shared/constants'
import { hydrateLocale, t } from '../shared/i18n'
import type { Channel } from '../shared/types'

let running = false
let cancelled = false

console.info('[ContentScout] content script loaded v' + CONTENT_VERSION)

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * Best-effort message to the service worker. Never awaited: the scan loop
 * must survive the SW being killed mid-scan (Chrome does this under memory
 * pressure — see ERR_INSUFFICIENT_RESOURCES in the tab).
 */
function sendNow(msg: ExtensionMessage): void {
  try {
    void chrome.runtime.sendMessage(msg).catch(() => {})
  } catch {
    /* SW gone — result is recovered via chrome.storage instead */
  }
}

/**
 * The final message is critical: retry until the SW acks it. A plain
 * fire-and-forget send can be lost, leaving the UI stuck at the last
 * progress state with no error.
 */
function sendUntilAcked(msg: ExtensionMessage, attemptsLeft = 10): void {
  try {
    chrome.runtime.sendMessage(msg, (response) => {
      const failed = Boolean(chrome.runtime.lastError) || !response?.ok
      if (failed && attemptsLeft > 0) {
        setTimeout(() => sendUntilAcked(msg, attemptsLeft - 1), 3_000)
      }
    })
  } catch {
    if (attemptsLeft > 0) {
      setTimeout(() => sendUntilAcked(msg, attemptsLeft - 1), 3_000)
    }
  }
}

function handleFrom(href: string): string | undefined {
  const m = href.match(/\/@([^/?#]+)/)
  if (!m) return undefined
  try {
    const raw = decodeURIComponent(m[1]).replace(/^@/, '').trim()
    return raw.length >= 3 ? `@${raw}` : undefined
  } catch {
    return undefined
  }
}

function readVisible(now: number): Channel[] {
  const map = new Map<string, Channel>()
  document.querySelectorAll('a[href]').forEach((node) => {
    const a = node as HTMLAnchorElement
    const href = a.href || a.getAttribute('href') || ''
    if (/\/watch|\/shorts|\/playlist|\/feed\/|\/post\//.test(href)) return
    const handle = handleFrom(href)
    const uc = href.match(/\/channel\/(UC[\w-]{20,})/)?.[1]
    const channelId = uc || handle
    if (!channelId) return
    const raw = (a.getAttribute('title') || a.getAttribute('aria-label') || a.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
    const name =
      raw && raw.length < 80 && !/abone|subscrib/i.test(raw)
        ? raw
        : (handle || channelId).replace(/^@/, '')
    const prev = map.get(channelId)
    if (!prev || name.length > prev.name.length) {
      map.set(channelId, {
        channelId,
        name,
        handle,
        url: handle ? `https://www.youtube.com/${handle}` : href,
        extractedAt: now,
        enabled: true,
        feedStatus: 'pending',
      })
    }
  })
  return [...map.values()]
}

function scrollDown(): boolean {
  const beforeY = window.scrollY
  const root = document.scrollingElement
  const beforeTop = root?.scrollTop ?? 0
  const last = document.querySelector(
    'ytd-channel-renderer, ytd-grid-channel-renderer, yt-lockup-view-model',
  )
  if (last) last.scrollIntoView({ block: 'end', inline: 'nearest' })
  window.scrollBy(0, Math.max(800, window.innerHeight))
  if (root) root.scrollTop += 900
  const browse = document.querySelector('ytd-browse')
  if (browse instanceof HTMLElement) browse.scrollTop += 900
  return window.scrollY > beforeY || (root?.scrollTop ?? 0) > beforeTop
}

function isSignedOut(): boolean {
  return Boolean(
    document.querySelector(
      'a[href*="accounts.google.com/ServiceLogin"], a[href*="accounts.google.com/servicelogin"], ytd-sign-in-promo-renderer',
    ),
  )
}

async function persistPendingResult(channels: Channel[]): Promise<void> {
  try {
    await chrome.storage.local.set({ [PENDING_SCAN_KEY]: { channels, at: Date.now() } })
  } catch (e) {
    console.error('[ContentScout] could not persist pending scan result', e)
  }
}

async function scanPage(): Promise<void> {
  if (running) return
  running = true
  cancelled = false
  const port = chrome.runtime.connect({ name: KEEPALIVE_PORT })
  port.onDisconnect.addListener(() => {
    console.info('[ContentScout] keepalive port disconnected (service worker gone)')
  })
  await hydrateLocale()
  const found = new Map<string, Channel>()
  const started = Date.now()
  let quiet = 0
  let ticks = 0
  try {
    sendNow({
      type: 'extract:progress',
      progress: { found: 0, status: t().scrollingChannels(0) },
    })
    for (let i = 0; i < 25 && !readVisible(Date.now()).length && !cancelled; i++) {
      await sleep(400)
    }
    if (cancelled) return
    if (!location.pathname.startsWith('/feed/channels')) {
      throw new Error(t().notOnChannelsPage)
    }
    if (isSignedOut()) throw new Error(t().notSignedIn)
    console.info('[ContentScout] scan started')
    while (!cancelled && Date.now() - started < 300_000 && quiet < 6) {
      const fresh = readVisible(Date.now()).filter((c) => !found.has(c.channelId))
      for (const c of fresh) found.set(c.channelId, c)
      if (fresh.length) quiet = 0
      else quiet++
      for (let i = 0; i < fresh.length; i += 50) {
        sendNow({
          type: 'extract:progress',
          progress: { found: found.size, status: t().scrollingChannels(found.size) },
          batch: fresh.slice(i, i + 50),
        })
      }
      if (!fresh.length) {
        sendNow({
          type: 'extract:progress',
          progress: { found: found.size, status: t().scrollingChannels(found.size) },
        })
      }
      ticks++
      if (ticks % 15 === 0) console.info(`[ContentScout] scan tick: ${found.size} channels`)
      const moved = scrollDown()
      if (!moved && quiet >= 3) break
      await sleep(800)
    }
    if (cancelled) return
    console.info('[ContentScout] scan loop done, found=' + found.size)
    if (!found.size) throw new Error(t().noChannelsFound)
    const channels = [...found.values()]
    await persistPendingResult(channels)
    sendUntilAcked({
      type: 'extract:complete',
      channels,
      channelIds: channels.map((c) => c.channelId),
      exhaustive: quiet >= 3,
    })
    console.info('[ContentScout] scan complete sent, ' + channels.length + ' channels')
  } catch (e) {
    if (cancelled) return
    console.error('[ContentScout] scan error', e)
    const message = e instanceof Error ? e.message : String(e)
    sendNow({ type: 'extract:error', message })
  } finally {
    running = false
    try {
      port.disconnect()
    } catch {
      /* ignore */
    }
  }
}

function onContentMessage(
  message: ExtensionMessage,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (r?: unknown) => void,
): boolean | undefined {
  if (!message?.type) return
  if (message.type === 'ping') {
    sendResponse({ type: 'pong', version: CONTENT_VERSION })
    return true
  }
  if (message.type === 'extract:start') {
    void scanPage()
    sendResponse({ ok: true })
    return true
  }
  if (message.type === 'extract:cancel') {
    cancelled = true
    sendResponse({ ok: true })
    return true
  }
  return false
}

/**
 * Injected on demand (possibly more than once per page): drop the listener of
 * any earlier instance — including one orphaned by an extension reload — so
 * only one handler answers.
 */
const scope = globalThis as { __contentScoutDispose?: () => void }
try {
  scope.__contentScoutDispose?.()
} catch {
  /* orphaned context */
}
chrome.runtime.onMessage.addListener(onContentMessage)
scope.__contentScoutDispose = () => chrome.runtime.onMessage.removeListener(onContentMessage)
