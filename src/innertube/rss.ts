export interface RssVideo {
  videoId: string
  title: string
  publishedAt: number
  viewCount: number
  thumbnailUrl: string
  isShort: boolean
}

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

export function parseChannelRssXml(xml: string): RssVideo[] {
  const out: RssVideo[] = []
  const seen = new Set<string>()
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g
  let m: RegExpExecArray | null
  while ((m = entryRe.exec(xml))) {
    const block = m[1]
    const videoId = (block.match(/<yt:videoId>\s*([^<\s]+)\s*<\/yt:videoId>/) ||
      block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/))?.[1]
    const published = block.match(/<published>\s*([^<\s]+)\s*<\/published>/)?.[1]
    if (!videoId || !published || seen.has(videoId)) continue
    const t = Date.parse(published)
    if (!Number.isFinite(t)) continue
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? videoId
    const views = Number(block.match(/views=['"](\d+)['"]/)?.[1] ?? 0)
    const link = block.match(/<link[^>]*href=['"]([^'"]+)['"]/)?.[1] ?? ''
    const thumb =
      block.match(/<media:thumbnail[^>]*url=['"]([^'"]+)['"]/)?.[1] ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    seen.add(videoId)
    out.push({
      videoId,
      title: decodeXml(titleRaw).trim() || videoId,
      publishedAt: t,
      viewCount: Number.isFinite(views) ? views : 0,
      thumbnailUrl: thumb.startsWith('http')
        ? thumb
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      isShort: /\/shorts\//i.test(link),
    })
  }
  return out
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { method: 'GET', credentials: 'omit', signal: ctrl.signal })
  } finally {
    clearTimeout(t)
  }
}

/** Last ~15 uploads with exact ISO publish times. Fail soft. */
export async function fetchChannelRss(
  channelId: string,
  timeoutMs = 8_000,
): Promise<RssVideo[]> {
  if (!channelId.startsWith('UC')) return []
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`
  try {
    const res = await fetchWithTimeout(url, timeoutMs)
    if (!res.ok) return []
    return parseChannelRssXml(await res.text())
  } catch {
    return []
  }
}
