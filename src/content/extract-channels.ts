import type { Channel } from '../shared/types'
import { dedupeChannelName } from '../shared/channel-display'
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

export function parseChannelCards(now = Date.now()): Channel[] {
  const cards = document.querySelectorAll(SELECTORS.channelCard)
  const map = new Map<string, Channel>()

  cards.forEach((card) => {
    const best = pickBestLinks(card)
    if (!best) return

    const { channelId, handle, href } = best
    const name = pickName(card, href, handle || channelId)
    const avatarUrl = pickAvatar(card)
    const url = channelUrl(channelId, handle, href)

    const existing = map.get(channelId)
    if (!existing) {
      map.set(channelId, {
        channelId,
        name,
        url,
        avatarUrl,
        handle,
        extractedAt: now,
        enabled: true,
        feedStatus: 'pending',
      })
    } else {
      if (!existing.avatarUrl && avatarUrl) existing.avatarUrl = avatarUrl
      if (handle && (!existing.handle || handle.length > (existing.handle?.length ?? 0))) {
        existing.handle = handle
        existing.url = channelUrl(channelId, handle, href)
      }
      if (existing.name === channelId && name !== channelId) existing.name = name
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

export async function runExtraction(
  onProgress: (found: number, status: string, batch?: Channel[]) => void,
  signal?: AbortSignal,
): Promise<Channel[]> {
  if (!location.href.includes('/feed/channels')) {
    throw new Error('Abonelik listesi sayfasında değilsiniz (/feed/channels).')
  }

  onProgress(0, 'Kanallar yükleniyor…')

  await autoScrollSubscriptionsFeed({
    signal,
    onTick: (count) => onProgress(count, `Kaydırılıyor… ${count} kanal`),
  })

  window.scrollTo(0, 0)
  await new Promise((r) => setTimeout(r, 400))
  window.scrollTo(0, document.documentElement.scrollHeight)
  await new Promise((r) => setTimeout(r, 600))

  const channels = parseChannelCards()
  if (!channels.length) {
    if (!isLoggedInHint()) {
      throw new Error('YouTube’da giriş yapılmamış görünüyor. Giriş yapıp tekrar deneyin.')
    }
    throw new Error('Hiç kanal bulunamadı. Sayfayı yenileyip tekrar deneyin.')
  }

  onProgress(channels.length, `${channels.length} kanal bulundu`, channels)
  return channels
}
