import { REQUEST_TIMEOUT_MS, URLS } from '../shared/constants'
import { dedupeChannelName } from '../shared/channel-display'
import { parseYtInitialDataFromHtml } from './parse'

export interface ChannelMeta {
  title?: string
  avatarUrl?: string
  handle?: string
  ucid?: string
}

function walk(obj: unknown, visit: (n: Record<string, unknown>) => void): void {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    for (const i of obj) walk(i, visit)
    return
  }
  const rec = obj as Record<string, unknown>
  visit(rec)
  for (const v of Object.values(rec)) walk(v, visit)
}

function extractMeta(data: unknown, html: string): ChannelMeta {
  const meta: ChannelMeta = {}

  const ogImage = html.match(
    /<meta\s+property="og:image"\s+content="([^"]+)"/i,
  )
  if (ogImage?.[1]) meta.avatarUrl = ogImage[1]

  const ogTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)
  if (ogTitle?.[1]) {
    meta.title = dedupeChannelName(
      ogTitle[1].replace(/\s*-\s*YouTube\s*$/i, '').trim(),
    )
  }

  const canonical = html.match(
    /<link\s+rel="canonical"\s+href="https:\/\/www\.youtube\.com\/(@[^"]+|channel\/UC[^"]+)"/i,
  )
  if (canonical?.[1]) {
    if (canonical[1].startsWith('@')) meta.handle = canonical[1]
    if (canonical[1].startsWith('channel/')) meta.ucid = canonical[1].slice('channel/'.length)
  }

  const channelIdMeta = html.match(/itemprop="channelId"\s+content="(UC[^"]+)"/)
  if (channelIdMeta?.[1]) meta.ucid = channelIdMeta[1]

  if (data) {
    walk(data, (node) => {
      if (!meta.ucid && typeof node.channelId === 'string' && node.channelId.startsWith('UC')) {
        meta.ucid = node.channelId
      }
      if (!meta.ucid && typeof node.externalId === 'string' && node.externalId.startsWith('UC')) {
        meta.ucid = node.externalId
      }
      if (
        !meta.handle &&
        typeof node.vanityChannelUrl === 'string' &&
        node.vanityChannelUrl.includes('@')
      ) {
        const m = node.vanityChannelUrl.match(/@[\w.-]+/)
        if (m) meta.handle = m[0]
      }
      if (!meta.title && node.title && typeof node.title === 'object') {
        const t = node.title as { simpleText?: string; runs?: { text?: string }[] }
        const text =
          t.simpleText || t.runs?.map((r) => r.text || '').join('') || ''
        if (text && text.length < 80 && !text.includes('http')) {
          meta.title = dedupeChannelName(text)
        }
      }
      // avatar thumbs
      if (!meta.avatarUrl && Array.isArray(node.thumbnails)) {
        const thumbs = node.thumbnails as { url?: string; width?: number }[]
        const best = [...thumbs].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]
        if (best?.url && /yt3\.|ggpht|googleusercontent/i.test(best.url)) {
          meta.avatarUrl = best.url
        }
      }
    })
  }

  return meta
}

/** Load channel about/home HTML to fill avatar, title, handle. */
export async function fetchChannelMeta(
  channelId: string,
  url?: string,
): Promise<ChannelMeta> {
  const target =
    url ||
    (channelId.startsWith('UC')
      ? `${URLS.youtubeOrigin}/channel/${channelId}`
      : channelId.startsWith('@')
        ? `${URLS.youtubeOrigin}/${channelId}`
        : `${URLS.youtubeOrigin}/channel/${channelId}`)

  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${target}?hl=en`, {
      credentials: 'include',
      signal: ctrl.signal,
      headers: { 'Accept-Language': 'en' },
      redirect: 'follow',
    })
    if (!res.ok) return {}
    const html = await res.text()
    const { data } = parseYtInitialDataFromHtml(html)
    return extractMeta(data, html)
  } catch {
    return {}
  } finally {
    clearTimeout(t)
  }
}
