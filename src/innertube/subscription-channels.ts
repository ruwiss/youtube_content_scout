import { INNERTUBE_API_KEY, INNERTUBE_CLIENT_VERSION, URLS } from '../shared/constants'
import type { Channel } from '../shared/types'
import { dedupeChannelName } from '../shared/channel-display'
import { jitter, sleep } from '../shared/parse-helpers'

const BROWSE_ID = 'FEchannels'
const MAX_PAGES = 80

export interface InnertubePageConfig {
  apiKey: string
  clientVersion: string
  visitorData?: string
  initialData: unknown | null
}

export interface SubscriptionPage {
  channels: Channel[]
  continuation: string | null
}

function walk(obj: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    for (const item of obj) walk(item, visit)
    return
  }
  const rec = obj as Record<string, unknown>
  visit(rec)
  for (const v of Object.values(rec)) walk(v, visit)
}

function textOf(node: unknown): string {
  if (!node) return ''
  if (typeof node === 'string') return node
  if (typeof node !== 'object') return ''
  const n = node as Record<string, unknown>
  if (typeof n.simpleText === 'string') return n.simpleText
  if (typeof n.content === 'string') return n.content
  if (typeof n.label === 'string') return n.label
  if (Array.isArray(n.runs)) {
    return n.runs.map((r) => (r as { text?: string }).text ?? '').join('')
  }
  return ''
}

function handleFromUrl(url: string): string | undefined {
  const m = url.match(/\/@([^/?#]+)/)
  if (!m) return undefined
  try {
    const raw = decodeURIComponent(m[1]).replace(/^@/, '').trim()
    if (raw.length < 3) return undefined
    return `@${raw}`
  } catch {
    return undefined
  }
}

function isUcid(value: string): boolean {
  return /^UC[\w-]{20,}$/.test(value)
}

function firstAvatar(node: unknown): string | undefined {
  let found: string | undefined
  const visit = (v: unknown, depth: number) => {
    if (found || depth > 7 || !v || typeof v !== 'object') return
    if (Array.isArray(v)) {
      for (const item of v) visit(item, depth + 1)
      return
    }
    const rec = v as Record<string, unknown>
    if (typeof rec.url === 'string' && /yt3\.|ggpht|googleusercontent/i.test(rec.url)) {
      found = rec.url.split('=')[0]
      return
    }
    for (const child of Object.values(rec)) visit(child, depth + 1)
  }
  visit(node, 0)
  return found
}

function navBits(node: Record<string, unknown>): { url: string; handle?: string; browseId?: string } {
  let url = ''
  let browseId: string | undefined
  walk(node, (n) => {
    if (!url && typeof n.canonicalBaseUrl === 'string') url = n.canonicalBaseUrl
    if (!url && typeof n.url === 'string' && /\/@|\/channel\/UC/.test(n.url)) url = n.url
    if (!browseId && typeof n.browseId === 'string' && isUcid(n.browseId)) browseId = n.browseId
  })
  return { url, handle: handleFromUrl(url), browseId }
}

function toChannel(
  channelId: string,
  name: string,
  url: string,
  handle: string | undefined,
  avatarUrl: string | undefined,
  now: number,
): Channel | null {
  if (!isUcid(channelId)) return null
  const cleanName = dedupeChannelName(name || channelId)
  const handleUrl = handle ? `https://www.youtube.com/${handle}` : ''
  return {
    channelId,
    name: cleanName && cleanName !== channelId ? cleanName : cleanName || channelId,
    url: handleUrl || (url.startsWith('http') ? url : `https://www.youtube.com/channel/${channelId}`),
    avatarUrl,
    handle,
    extractedAt: now,
    enabled: true,
    feedStatus: 'pending',
  }
}

function fromClassic(vr: Record<string, unknown>, now: number): Channel | null {
  const id = String(vr.channelId ?? '')
  if (!isUcid(id)) return null
  const nav = navBits(vr)
  const name = textOf(vr.title) || textOf(vr.displayName) || nav.handle || id
  return toChannel(id, name, nav.url, nav.handle, firstAvatar(vr.thumbnail ?? vr), now)
}

function fromLockup(lockup: Record<string, unknown>, now: number): Channel | null {
  const type = String(lockup.contentType ?? '')
  const id = String(lockup.contentId ?? '')
  if (!type.includes('CHANNEL') && !isUcid(id)) return null
  const nav = navBits(lockup)
  const channelId = isUcid(id) ? id : nav.browseId
  if (!channelId) return null
  let name = ''
  walk(lockup, (n) => {
    if (name) return
    if (typeof n.content === 'string' && n.content.length > 1 && n.content.length < 120) {
      name = n.content
    }
  })
  return toChannel(channelId, name || nav.handle || channelId, nav.url, nav.handle, firstAvatar(lockup), now)
}

function absorbNode(node: Record<string, unknown>, now: number, into: Map<string, Channel>): void {
  const classic =
    (node.gridChannelRenderer as Record<string, unknown> | undefined) ||
    (node.channelRenderer as Record<string, unknown> | undefined) ||
    (node.compactChannelRenderer as Record<string, unknown> | undefined) ||
    (node.channelListItemRenderer as Record<string, unknown> | undefined)
  if (classic) {
    const ch = fromClassic(classic, now)
    if (ch) into.set(ch.channelId, ch)
  }
  if (node.lockupViewModel && typeof node.lockupViewModel === 'object') {
    const ch = fromLockup(node.lockupViewModel as Record<string, unknown>, now)
    if (ch) into.set(ch.channelId, ch)
  }
}

function tokenFrom(node: unknown): string | null {
  if (!node || typeof node !== 'object') return null
  const rec = node as Record<string, unknown>
  const direct = rec.continuationCommand as { token?: string } | undefined
  if (typeof direct?.token === 'string' && direct.token.length > 20) return direct.token
  const next = rec.nextContinuationData as { continuation?: string } | undefined
  if (typeof next?.continuation === 'string' && next.continuation.length > 20) return next.continuation
  const ep = rec.continuationEndpoint as Record<string, unknown> | undefined
  if (ep) return tokenFrom(ep)
  const commands = (rec.commandExecutorCommand as { commands?: unknown[] } | undefined)?.commands
  if (Array.isArray(commands)) {
    for (const cmd of commands) {
      const t = tokenFrom(cmd)
      if (t) return t
    }
  }
  return null
}

function scanRoots(data: unknown): unknown[] {
  const roots: unknown[] = []
  walk(data, (node) => {
    if (node.twoColumnBrowseResultsRenderer) roots.push(node.twoColumnBrowseResultsRenderer)
    if (node.appendContinuationItemsAction) roots.push(node.appendContinuationItemsAction)
    if (node.gridContinuation) roots.push(node.gridContinuation)
    if (node.continuationContents) roots.push(node.continuationContents)
    if (node.reloadContinuationItemsCommand) roots.push(node.reloadContinuationItemsCommand)
  })
  return roots.length ? roots : [data]
}

export function extractSubscriptionPage(data: unknown, now = Date.now()): SubscriptionPage {
  const into = new Map<string, Channel>()
  let continuation: string | null = null

  for (const root of scanRoots(data)) walk(root, (node) => {
    absorbNode(node, now, into)
    for (const value of Object.values(node)) {
      if (!Array.isArray(value)) continue
      let hasChannel = false
      let token: string | null = null
      for (const item of value) {
        if (!item || typeof item !== 'object') continue
        const rec = item as Record<string, unknown>
        if (
          rec.gridChannelRenderer ||
          rec.channelRenderer ||
          rec.compactChannelRenderer ||
          rec.channelListItemRenderer ||
          rec.lockupViewModel
        ) {
          hasChannel = true
        }
        const cir = rec.continuationItemRenderer
        const t = tokenFrom(cir ?? rec)
        if (t) token = t
      }
      if (token && hasChannel) continuation = token
      else if (token && !continuation) continuation = token
    }
  })

  return { channels: [...into.values()], continuation }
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

export function readPageInnertubeConfig(): InnertubePageConfig {
  let apiKey = INNERTUBE_API_KEY
  let clientVersion = INNERTUBE_CLIENT_VERSION
  let visitorData: string | undefined
  let initialData: unknown | null = null

  const seed = document.getElementById('ytcs-scan-seed')
  if (seed?.textContent) {
    try {
      const parsed = JSON.parse(seed.textContent) as {
        apiKey?: string | null
        clientVersion?: string | null
        visitorData?: string | null
        initialData?: unknown
      }
      if (parsed.apiKey) apiKey = parsed.apiKey
      if (parsed.clientVersion) clientVersion = parsed.clientVersion
      if (parsed.visitorData) visitorData = parsed.visitorData
      if (parsed.initialData) initialData = parsed.initialData
    } catch {
      /* ignore */
    }
    seed.remove()
  }

  if (!initialData) {
    const scripts = document.querySelectorAll('script')
    for (const script of scripts) {
      const text = script.textContent || ''
      if (!text.includes('ytInitialData') && !text.includes('INNERTUBE_')) continue
      const key = text.match(/"INNERTUBE_API_KEY":"([^"]+)"/)
      const ver = text.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)
      const vis = text.match(/"VISITOR_DATA":"([^"]+)"/)
      if (key?.[1]) apiKey = key[1]
      if (ver?.[1]) clientVersion = ver[1]
      if (vis?.[1]) visitorData = vis[1]
      if (!initialData && text.includes('ytInitialData')) {
        const at = text.indexOf('ytInitialData')
        const brace = text.indexOf('{', at)
        const json = brace === -1 ? null : sliceJson(text, brace)
        if (json) {
          try {
            initialData = JSON.parse(json)
          } catch {
            /* ignore */
          }
        }
      }
      if (initialData && visitorData) break
    }
  }

  return { apiKey, clientVersion, visitorData, initialData }
}

export type BrowsePoster = (body: Record<string, unknown>, cfg: InnertubePageConfig) => Promise<unknown>

export async function postSubscriptionBrowse(body: Record<string, unknown>, cfg: InnertubePageConfig): Promise<unknown> {
  const url = `${URLS.innertubeBrowse}?key=${encodeURIComponent(cfg.apiKey)}&prettyPrint=false`
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept-Language': 'en',
    'X-Youtube-Client-Name': '1',
    'X-Youtube-Client-Version': cfg.clientVersion,
  }
  if (cfg.visitorData) headers['X-Goog-Visitor-Id'] = cfg.visitorData
  const payload = JSON.stringify({
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: cfg.clientVersion,
        hl: 'en',
        gl: 'US',
        visitorData: cfg.visitorData,
      },
    },
    ...body,
  })
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12_000)
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: payload,
    signal: ctrl.signal,
  }).finally(() => clearTimeout(timer))
  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH')
  }
  if (!res.ok) throw new Error(`Browse HTTP ${res.status}`)
  return res.json()
}

export async function scanSubscriptionChannels(opts: {
  signal?: AbortSignal
  config?: InnertubePageConfig
  post?: BrowsePoster
  onPage: (channels: Channel[], found: number) => void | Promise<void>
}): Promise<{ count: number; exhaustive: boolean }> {
  const cfg = opts.config ?? readPageInnertubeConfig()
  const post = opts.post ?? postSubscriptionBrowse
  const found = new Map<string, Channel>()
  let exhaustive = false

  const take = async (data: unknown) => {
    const page = extractSubscriptionPage(data)
    for (const ch of page.channels) found.set(ch.channelId, ch)
    await opts.onPage(page.channels, found.size)
    return page.continuation
  }

  let token: string | null = null
  if (cfg.initialData) {
    token = await take(cfg.initialData)
  }

  if (!found.size) {
    const first = await post({ browseId: BROWSE_ID }, cfg)
    token = await take(first)
  }

  let stale = 0
  let page = 0
  while (token && page < MAX_PAGES) {
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    page++
    await sleep(jitter(40, 120))
    const before = found.size
    let data: unknown
    try {
      data = await post({ continuation: token }, cfg)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg === 'AUTH') throw e
      if (/429|503/.test(msg) && page < 3) {
        await sleep(1500)
        continue
      }
      break
    }
    const next = await take(data)
    if (found.size === before) {
      stale++
      if (stale >= 2) {
        exhaustive = true
        break
      }
    } else {
      stale = 0
    }
    if (!next || next === token) {
      exhaustive = !next
      break
    }
    token = next
  }

  if (!token) exhaustive = true
  return { count: found.size, exhaustive }
}
