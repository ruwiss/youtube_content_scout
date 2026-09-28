import type { Channel } from '../shared/types'
import { dedupeChannelName } from '../shared/channel-display'
import { t } from '../shared/i18n'
import {
  extractSubscriptionPage,
  postSubscriptionBrowse,
  readPageInnertubeConfig,
  scanSubscriptionChannels,
  type InnertubePageConfig,
} from '../innertube/subscription-channels'
import { SELECTORS } from './selectors'
import { autoScrollSubscriptionsFeed } from './scroll'

/** Full path segment after /@ — do NOT use \w (breaks on non-ASCII / long handles). */
function handleFromPath(pathname: string): string | null {
  const m = pathname.match(/\/@([^/?#]+)/)
  if (!m) return null
  try {
    const raw = decodeURIComponent(m[1]).replace(/^@/, '').trim()
    // YouTube handles: letters, digits, underscore, hyphen, period; min 3
    if (raw.length < 3) return null
    return `@${raw}`
  } catch {
    return null
  }
}

function ucidFromPath(pathname: string): string | null {
  const m = pathname.match(/\/channel\/(UC[\w-]{20,})/)
  return m?.[1] ?? null
}

function pickBestLinks(card: Element): {
  channelId: string
  handle?: string
  href: string
} | null {
  const anchors = Array.from(card.querySelectorAll('a[href]')) as HTMLAnchorElement[]
  let ucid: string | undefined
  let handle: string | undefined
  let href = ''

  for (const a of anchors) {
    let path = ''
    try {
      const u = new URL(a.href, 'https://www.youtube.com')
      path = u.pathname
      // Skip non-channel links (watch, playlist, etc.)
      if (path.includes('/watch') || path.includes('/post/') || path.includes('/playlist')) continue
    } catch {
      continue
    }

    const uc = ucidFromPath(path)
    if (uc) {
      ucid = uc
      href = a.href
    }

    const h = handleFromPath(path)
    if (h) {
      // Keep the longest handle (truncated vanity links appear in some UIs)
      if (!handle || h.length > handle.length) {
        handle = h
        if (!ucid) href = a.href
      }
    }
  }

  // Fallback: main link only
  if (!ucid && !handle) {
    const main =
      (card.querySelector(SELECTORS.channelLink) as HTMLAnchorElement | null) ||
      (card.querySelector('a#main-link') as HTMLAnchorElement | null)
    if (main?.href) {
      try {
        const path = new URL(main.href, 'https://www.youtube.com').pathname
        ucid = ucidFromPath(path) ?? undefined
        handle = handleFromPath(path) ?? undefined
        href = main.href
      } catch {
        /* ignore */
      }
    }
  }

  if (!ucid && !handle) return null

  // Prefer stable UC id as primary key; keep full @handle for display + resolve
  const channelId = ucid || (handle as string)
  if (!href) {
    href = ucid
      ? `https://www.youtube.com/channel/${ucid}`
      : `https://www.youtube.com/${handle}`
  }

  return { channelId, handle, href }
}

function channelUrl(id: string, handle: string | undefined, href: string): string {
  if (handle) return `https://www.youtube.com/${handle}`
  if (id.startsWith('UC')) return `https://www.youtube.com/channel/${id}`
  if (id.startsWith('@')) return `https://www.youtube.com/${id}`
  return href.startsWith('http') ? href : `https://www.youtube.com${href}`
}

function pickName(card: Element, linkHref: string, fallback: string): string {
  const selectors = [
    '#channel-title yt-formatted-string',
    '#channel-title',
    '#text-container yt-formatted-string#text',
    'yt-formatted-string#text',
    '#info-section yt-formatted-string#text',
  ]
  for (const sel of selectors) {
    const el = card.querySelector(sel)
    if (!el) continue
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (t && t.length < 120) return dedupeChannelName(t)
  }

  try {
    const a = card.querySelector(`a[href="${CSS.escape(new URL(linkHref).pathname)}"]`)
    const aria = (a as HTMLElement | null)?.getAttribute('aria-label')
    if (aria) {
      const cleaned = aria
        .replace(/\d[\d.,]*\s*[KMB]?\s*subscribers?/i, '')
        .replace(/\d[\d.,]*\s*[KMB]?\s*abone.*/i, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (cleaned) return dedupeChannelName(cleaned)
    }
  } catch {
    /* ignore */
  }

  return dedupeChannelName(fallback.replace(/^@/, ''))
}

function pickAvatar(card: Element): string | undefined {
  const imgs = Array.from(card.querySelectorAll('img')) as HTMLImageElement[]
  for (const img of imgs) {
    const src =
      img.currentSrc ||
      img.src ||
      img.getAttribute('src') ||
      img.getAttribute('data-thumb') ||
      ''
    if (!src || src.startsWith('data:')) continue
    if (/yt3\.|ggpht|googleusercontent/i.test(src)) return src
  }
  for (const img of imgs) {
    const src = img.currentSrc || img.src || img.getAttribute('src') || ''
    if (src && !src.startsWith('data:') && src.length > 20) return src
  }
  return undefined
}

function feedRoot(): ParentNode {
  return (
    document.querySelector('ytd-browse #primary') ||
    document.querySelector('ytd-two-column-browse-results-renderer') ||
    document.body
  )
}

function cardToChannel(card: Element, now: number): Channel | null {
  const best = pickBestLinks(card)
  if (!best) return null
  const { channelId, handle, href } = best
  return {
    channelId,
    name: pickName(card, href, handle || channelId),
    url: channelUrl(channelId, handle, href),
    avatarUrl: pickAvatar(card),
    handle,
    extractedAt: now,
    enabled: true,
    feedStatus: 'pending',
  }
}

export function parseChannelCards(now = Date.now()): Channel[] {
  const cards = feedRoot().querySelectorAll(SELECTORS.channelCard)
  const map = new Map<string, Channel>()

  cards.forEach((card) => {
    const next = cardToChannel(card, now)
    if (!next) return
    const existing = map.get(next.channelId)
    if (!existing) {
      map.set(next.channelId, next)
    } else {
      if (!existing.avatarUrl && next.avatarUrl) existing.avatarUrl = next.avatarUrl
      if (next.handle && (!existing.handle || next.handle.length > (existing.handle?.length ?? 0))) {
        existing.handle = next.handle
        existing.url = next.url
      }
      if (existing.name === next.channelId && next.name !== next.channelId) existing.name = next.name
    }
  })

  // Merge: if we have both @handle and UC rows for same card somehow, prefer UC
  // (map keys already prefer UC when available on a single card)

  return [...map.values()]
}

export function isLoggedInHint(): boolean {
  const text = document.body?.innerText?.slice(0, 5000) ?? ''
  if (/sign in to see|oturum aç|sign in/i.test(text) && !parseChannelCards().length) {
    return false
  }
  return true
}

function headerChannelTotal(): number | undefined {
  const root =
    document.querySelector('ytd-browse #header') ||
    document.querySelector('yt-page-header-view-model') ||
    document.querySelector('#page-header')
  const text = (root?.textContent || '').replace(/\s+/g, ' ')
  const m = text.match(/([\d][\d.,\s]{0,12})\s*(channels|kanal)/i)
  if (!m) return undefined
  const n = Number(m[1].replace(/[^\d]/g, ''))
  return n > 0 && n < 100_000 ? n : undefined
}

export async function runExtraction(
  onProgress: (found: number, status: string, batch?: Channel[]) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<{ channels: Channel[]; exhaustive: boolean }> {
  if (!location.href.includes('/feed/channels')) {
    throw new Error(t().notOnChannelsPage)
  }

  await onProgress(0, t().loadingChannels)

  const found = new Map<string, Channel>()
  const pending: Channel[] = []
  const totalHint = headerChannelTotal()

  const absorb = (list: Channel[]) => {
    for (const c of list) {
      const prev = found.get(c.channelId)
      if (!prev) {
        found.set(c.channelId, c)
        pending.push(c)
        continue
      }
      const next: Channel = {
        ...prev,
        name: prev.name && prev.name !== prev.channelId ? prev.name : c.name,
        handle: c.handle && (!prev.handle || c.handle.length > prev.handle.length) ? c.handle : prev.handle,
        avatarUrl: prev.avatarUrl || c.avatarUrl,
        url: c.handle ? c.url : prev.url,
      }
      found.set(c.channelId, next)
      if (next.avatarUrl !== prev.avatarUrl || next.handle !== prev.handle || next.name !== prev.name) {
        pending.push(next)
      }
    }
  }

  const flush = async () => {
    const batch = pending.splice(0, pending.length)
    await onProgress(found.size, t().scanPage(found.size, totalHint), batch.length ? batch : undefined)
  }

  let exhaustive = false
  let usePageFetch = false
  const post = async (body: Record<string, unknown>, cfg: InnertubePageConfig) => {
    if (!usePageFetch) {
      try {
        const data = await postSubscriptionBrowse(body, cfg)
        const page = extractSubscriptionPage(data)
        if (page.channels.length || page.continuation) return data
      } catch (e) {
        if ((e as Error)?.message === 'AUTH') throw e
      }
      usePageFetch = true
    }
    const res = (await chrome.runtime.sendMessage({
      type: 'extract:browse',
      body,
      apiKey: cfg.apiKey,
      clientVersion: cfg.clientVersion,
      visitorData: cfg.visitorData,
    })) as { json?: unknown; error?: string }
    if (!res?.json) throw new Error(res?.error || t().emptyResponse)
    return res.json
  }

  try {
    const scanned = await scanSubscriptionChannels({
      signal,
      config: { ...readPageInnertubeConfig(), initialData: null },
      post,
      onPage: async (channels, count) => {
        absorb(channels)
        await onProgress(count, t().scanPage(count, totalHint), channels.length ? channels : undefined)
      },
    })
    exhaustive = scanned.exhaustive
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e
    if ((e as Error)?.message === 'AUTH') throw new Error(t().notSignedIn)
    exhaustive = false
  }

  const covered = found.size > 0 && (exhaustive || found.size >= 8)
  const absorbDom = async () => {
    const cards = [...feedRoot().querySelectorAll(SELECTORS.channelCard)]
    const now = Date.now()
    for (let i = 0; i < cards.length; i++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const next = cardToChannel(cards[i], now)
      if (next) absorb([next])
      if (i % 20 === 19) {
        await flush()
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    await flush()
  }

  if (!covered) {
    await absorbDom()
    if (!(totalHint != null && found.size >= totalHint)) {
      await autoScrollSubscriptionsFeed({
        signal,
        onTick: async () => {
          await absorbDom()
          return found.size
        },
      })
    }
    await absorbDom()
    exhaustive = found.size > 0 && totalHint != null && found.size >= totalHint * 0.9
  }

  const channels = [...found.values()]
  if (!channels.length) {
    if (!isLoggedInHint()) throw new Error(t().notSignedIn)
    throw new Error(t().noChannelsFound)
  }

  await onProgress(channels.length, t().channelsFound(channels.length))
  return { channels, exhaustive }
}
