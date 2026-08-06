import { REQUEST_TIMEOUT_MS, URLS } from '../shared/constants'
import { parseYtInitialDataFromHtml } from './parse'

function walkFindChannelId(obj: unknown): string | null {
  if (!obj || typeof obj !== 'object') return null
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const f = walkFindChannelId(item)
      if (f) return f
    }
    return null
  }
  const rec = obj as Record<string, unknown>
  if (typeof rec.channelId === 'string' && /^UC[\w-]{20,}$/.test(rec.channelId)) {
    return rec.channelId
  }
  if (typeof rec.externalId === 'string' && /^UC[\w-]{20,}$/.test(rec.externalId)) {
    return rec.externalId
  }
  if (typeof rec.browseId === 'string' && /^UC[\w-]{20,}$/.test(rec.browseId)) {
    return rec.browseId
  }
  for (const v of Object.values(rec)) {
    const f = walkFindChannelId(v)
    if (f) return f
  }
  return null
}

function extractUcidFromHtml(html: string): string | null {
  const patterns = [
    /itemprop="channelId"\s+content="(UC[\w-]{20,})"/,
    /"channelId"\s*:\s*"(UC[\w-]{20,})"/,
    /"externalId"\s*:\s*"(UC[\w-]{20,})"/,
    /"browseId"\s*:\s*"(UC[\w-]{20,})"/,
    /\/channel\/(UC[\w-]{20,})/,
  ]
  for (const re of patterns) {
    const m = html.match(re)
    if (m?.[1]) return m[1]
  }
  const { data } = parseYtInitialDataFromHtml(html)
  if (data) return walkFindChannelId(data)
  return null
}

function buildTarget(channelIdOrHandle: string, url?: string): string {
  if (url && (url.includes('youtube.com/') || url.startsWith('/'))) {
    return url.startsWith('http') ? url : `${URLS.youtubeOrigin}${url}`
  }
  if (channelIdOrHandle.startsWith('@')) {
    return `${URLS.youtubeOrigin}/${channelIdOrHandle}`
  }
  if (channelIdOrHandle.startsWith('user:')) {
    return `${URLS.youtubeOrigin}/user/${channelIdOrHandle.slice(5)}`
  }
  if (channelIdOrHandle.startsWith('c:')) {
    return `${URLS.youtubeOrigin}/c/${channelIdOrHandle.slice(2)}`
  }
  if (channelIdOrHandle.startsWith('UC')) {
    return `${URLS.youtubeOrigin}/channel/${channelIdOrHandle}`
  }
  return `${URLS.youtubeOrigin}/@${channelIdOrHandle.replace(/^@/, '')}`
}

/**
 * Resolve @handle / custom URL to UC… channel id.
 * Uses the user's YouTube cookies (credentials: include) so consent walls are less likely.
 */
export async function resolveToUcid(
  channelIdOrHandle: string,
  url?: string,
): Promise<string | null> {
  if (channelIdOrHandle.startsWith('UC') && channelIdOrHandle.length >= 22) {
    return channelIdOrHandle
  }

  const targets = [
    buildTarget(channelIdOrHandle, url),
    // videos tab often embeds externalId reliably
    `${buildTarget(channelIdOrHandle, url).replace(/\/$/, '')}/videos`,
  ]

  for (const target of targets) {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS + 4000)
    try {
      const res = await fetch(`${target}${target.includes('?') ? '&' : '?'}hl=en`, {
        credentials: 'include',
        signal: ctrl.signal,
        headers: {
          'Accept-Language': 'en',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        },
        redirect: 'follow',
      })
      if (!res.ok) continue
      const html = await res.text()
      const id = extractUcidFromHtml(html)
      if (id) return id
    } catch {
      /* try next */
    } finally {
      clearTimeout(t)
    }
  }

  return null
}
