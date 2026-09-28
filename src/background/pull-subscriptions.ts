export interface PulledChannel {
  channelId: string
  name: string
  url: string
  handle?: string
  avatarUrl?: string
}

export interface PullPageResult {
  channels: PulledChannel[]
  continuation: string | null
  error?: string
}

export async function fetchSubscriptionPage(continuation: string | null): Promise<PullPageResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 15_000)
  try {
    const res = await fetch(
      continuation
        ? 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false'
        : 'https://www.youtube.com/feed/channels?hl=en&gl=US',
      {
        method: continuation ? 'POST' : 'GET',
        credentials: 'include',
        signal: ctrl.signal,
        headers: continuation
          ? {
              'Content-Type': 'application/json',
              'X-Youtube-Client-Name': '1',
              'X-Youtube-Client-Version': '2.20250320.01.00',
            }
          : { 'Accept-Language': 'en' },
        body: continuation
          ? JSON.stringify({
              context: {
                client: {
                  clientName: 'WEB',
                  clientVersion: '2.20250320.01.00',
                  hl: 'en',
                  gl: 'US',
                },
              },
              continuation,
            })
          : undefined,
      },
    )
    if (res.status === 401 || res.status === 403) return { channels: [], continuation: null, error: 'AUTH' }
    if (!res.ok) return { channels: [], continuation: null, error: `HTTP ${res.status}` }
    const text = await res.text()
    if (!continuation && /ServiceLogin|accounts\.google\.com/i.test(text.slice(0, 3000)) && !text.includes('channelId')) {
      return { channels: [], continuation: null, error: 'AUTH' }
    }
    return channelsFromText(text)
  } catch (e) {
    return { channels: [], continuation: null, error: e instanceof Error ? e.message : String(e) }
  } finally {
    clearTimeout(timer)
  }
}

export function channelsFromText(text: string): PullPageResult {
  const map = new Map<string, PulledChannel>()
  const re = /"(?:channelId|browseId)":"(UC[\w-]{22})"/g
  let match: RegExpExecArray | null
  let lastIdAt = -1
  while ((match = re.exec(text))) {
    lastIdAt = match.index
    const slice = text.slice(Math.max(0, match.index - 300), match.index + 1400)
    if (/watch\?v=|"videoId":/.test(slice) && !/canonicalBaseUrl|\/@/.test(slice)) continue
    const rawUrl =
      slice.match(/"canonicalBaseUrl":"([^"]+)"/)?.[1] ||
      slice.match(/"url":"(\/@[^"\\]+)"/)?.[1] ||
      ''
    const rawName =
      slice.match(/"simpleText":"((?:\\.|[^"\\]){1,90})"/)?.[1] ||
      slice.match(/"content":"((?:\\.|[^"\\]){1,90})"/)?.[1] ||
      ''
    const name = /subscriber|abone/i.test(rawName) ? '' : rawName
    if (!rawUrl && !name) continue
    const id = match[1]
    if (map.has(id)) continue
    const handleMatch = rawUrl.match(/\/@([^/?#"]+)/)
    const handle = handleMatch ? `@${handleMatch[1]}` : undefined
    map.set(id, {
      channelId: id,
      name: (name || handle || id).replace(/\s+/g, ' ').trim(),
      url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${id}`,
      handle,
      avatarUrl: slice.match(/https:\/\/yt3\.googleusercontent\.com\/[^"\\]+/)?.[0],
    })
  }
  const after = lastIdAt >= 0 ? text.slice(lastIdAt) : text
  return {
    channels: [...map.values()],
    continuation: after.match(/"token":"([^"]{80,})"/)?.[1] ?? null,
  }
}

export async function pullSubscriptionPage(continuation: string | null): Promise<PullPageResult> {
  function isUcid(value: string): boolean {
    return /^UC[\w-]{20,}$/.test(value)
  }

  function sliceJson(text: string, start: number): string | null {
    let i = start
    while (i < text.length && text[i] <= ' ') i++
    const open = text[i]
    if (open !== '{' && open !== '[') return null
    const close = open === '{' ? '}' : ']'
    let depth = 0
    let inStr = false
    let esc = false
    for (let j = i; j < text.length; j++) {
      const ch = text[j]
      if (inStr) {
        if (esc) {
          esc = false
          continue
        }
        if (ch === '\\') {
          esc = true
          continue
        }
        if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') {
        inStr = true
        continue
      }
      if (ch === open) depth++
      else if (ch === close) {
        depth--
        if (depth === 0) return text.slice(i, j + 1)
      }
    }
    return null
  }

  function readInitial(html: string): unknown | null {
    const at = html.indexOf('ytInitialData')
    if (at === -1) return null
    const brace = html.indexOf('{', at)
    if (brace === -1) return null
    const json = sliceJson(html, brace)
    if (!json) return null
    try {
      return JSON.parse(json) as unknown
    } catch {
      return null
    }
  }

  function handleFrom(url: string): string | undefined {
    const m = url.match(/\/@([^/?#"]+)/)
    if (!m) return undefined
    try {
      const raw = decodeURIComponent(m[1]).replace(/^@/, '').trim()
      return raw.length >= 3 ? `@${raw}` : undefined
    } catch {
      return undefined
    }
  }

  function add(map: Map<string, PulledChannel>, id: string, name: string, url: string, avatar?: string) {
    if (!isUcid(id) || map.has(id)) return
    const handle = handleFrom(url)
    map.set(id, {
      channelId: id,
      name: (name || handle || id).replace(/\s+/g, ' ').trim(),
      url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${id}`,
      handle,
      avatarUrl: avatar,
    })
  }

  function unescapeText(value: string): string {
    try {
      return JSON.parse(`"${value}"`) as string
    } catch {
      return value
    }
  }

  function fromText(text: string): { channels: PulledChannel[]; continuation: string | null } {
    const map = new Map<string, PulledChannel>()
    const re = /"(?:channelId|browseId)":"(UC[\w-]{22})"/g
    let match: RegExpExecArray | null
    let lastIdAt = -1
    while ((match = re.exec(text))) {
      lastIdAt = match.index
      const slice = text.slice(Math.max(0, match.index - 300), match.index + 1400)
      if (/watch\?v=|"videoId":/.test(slice) && !/canonicalBaseUrl|\/@/.test(slice)) continue
      const url =
        slice.match(/"canonicalBaseUrl":"([^"]+)"/)?.[1] ||
        slice.match(/"url":"(\/@[^"\\]+)"/)?.[1] ||
        ''
      const rawName =
        slice.match(/"simpleText":"((?:\\.|[^"\\]){1,90})"/)?.[1] ||
        slice.match(/"content":"((?:\\.|[^"\\]){1,90})"/)?.[1] ||
        ''
      const avatar = slice.match(/https:\/\/yt3\.googleusercontent\.com\/[^"\\]+/)?.[0]
      const name = /subscriber|abone/i.test(rawName) ? '' : unescapeText(rawName)
      if (!url && !name) continue
      add(map, match[1], name, url, avatar)
    }
    const after = lastIdAt >= 0 ? text.slice(lastIdAt) : text
    const continuation = after.match(/"token":"([^"]{80,})"/)?.[1] ?? null
    return { channels: [...map.values()], continuation }
  }

  async function authHeader(): Promise<string | undefined> {
    const sapisid = document.cookie.match(/(?:^|;\s*)SAPISID=([^;]+)/)?.[1]
    if (!sapisid || !crypto.subtle) return undefined
    const ts = Math.floor(Date.now() / 1000)
    const origin = 'https://www.youtube.com'
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${ts} ${decodeURIComponent(sapisid)} ${origin}`))
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
    return `SAPISIDHASH ${ts}_${hex}`
  }

  const cfg = (window as unknown as { ytcfg?: { get?: (k: string) => unknown } }).ytcfg
  const read = (key: string) => {
    try {
      const v = cfg?.get?.(key)
      return typeof v === 'string' ? v : ''
    } catch {
      return ''
    }
  }
  const apiKey = read('INNERTUBE_API_KEY') || 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8'
  const clientVersion = read('INNERTUBE_CLIENT_VERSION') || '2.20250320.01.00'
  const visitorData = read('VISITOR_DATA')

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8_000)
  try {
    if (!continuation) {
      const live = (window as unknown as { ytInitialData?: unknown }).ytInitialData
      if (live) {
        const parsed = fromText(JSON.stringify(live))
        if (parsed.channels.length) return parsed
      }
      const res = await fetch('https://www.youtube.com/feed/channels?hl=en&gl=US', {
        credentials: 'include',
        signal: ctrl.signal,
      })
      if (res.status === 401 || res.status === 403) return { channels: [], continuation: null, error: 'AUTH' }
      const html = await res.text()
      if (/accounts\.google\.com|ServiceLogin|sign in to youtube/i.test(html.slice(0, 4000)) && !html.includes('ytInitialData')) {
        return { channels: [], continuation: null, error: 'AUTH' }
      }
      const fromHtml = fromText(html)
      if (fromHtml.channels.length) return fromHtml
      const data = readInitial(html)
      if (!data) return { channels: [], continuation: null, error: 'NO_DATA' }
      return fromText(JSON.stringify(data))
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Youtube-Client-Name': '1',
      'X-Youtube-Client-Version': clientVersion,
    }
    if (visitorData) headers['X-Goog-Visitor-Id'] = visitorData
    const auth = await authHeader()
    if (auth) headers.Authorization = auth
    const res = await fetch(
      `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
      {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB',
              clientVersion,
              hl: 'en',
              gl: 'US',
              visitorData: visitorData || undefined,
            },
          },
          continuation,
        }),
      },
    )
    if (res.status === 401 || res.status === 403) return { channels: [], continuation: null, error: 'AUTH' }
    if (!res.ok) return { channels: [], continuation: null, error: `HTTP ${res.status}` }
    return fromText(await res.text())
  } catch (e) {
    return { channels: [], continuation: null, error: e instanceof Error ? e.message : String(e) }
  } finally {
    clearTimeout(timer)
  }
}
