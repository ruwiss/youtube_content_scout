import { parseDurationToSeconds, parseRelativeDate, parseViewCount } from '../shared/parse-helpers'

export interface ParsedVideoItem {
  videoId: string
  title: string
  publishedAt: number | null
  viewCount: number
  thumbnailUrl: string
  isShort: boolean
  /** Duration in seconds */
  durationSeconds: number | null
}

function extractDurationSeconds(root: unknown): number | null {
  let found: number | null = null
  walk(root, (node) => {
    if (found != null) return
    // Classic lengthText
    if (node.lengthText) {
      const t = textRuns(node.lengthText)
      const d = parseDurationToSeconds(t)
      if (d != null && d > 0) {
        found = d
        return
      }
    }
    // Thumbnail time overlay
    if (node.thumbnailOverlayTimeStatusRenderer) {
      const ov = node.thumbnailOverlayTimeStatusRenderer as Record<string, unknown>
      const t = textRuns(ov.text)
      const d = parseDurationToSeconds(t)
      if (d != null && d > 0) {
        found = d
        return
      }
    }
    // lengthInSeconds field
    if (typeof node.lengthInSeconds === 'string' || typeof node.lengthInSeconds === 'number') {
      const n = Number(node.lengthInSeconds)
      if (Number.isFinite(n) && n > 0) {
        found = Math.floor(n)
        return
      }
    }
    // ISO 8601 approximate in some payloads
    if (typeof node.lengthSeconds === 'string' || typeof node.lengthSeconds === 'number') {
      const n = Number(node.lengthSeconds)
      if (Number.isFinite(n) && n > 0) {
        found = Math.floor(n)
      }
    }
  })
  return found
}

export interface PageParseResult {
  videos: ParsedVideoItem[]
  continuation: string | null
  clientVersion: string | null
  apiKey: string | null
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

function pickThumb(thumbs: unknown): string {
  if (!Array.isArray(thumbs) || !thumbs.length) return ''
  const sorted = [...thumbs].sort(
    (a, b) => ((b as { width?: number }).width ?? 0) - ((a as { width?: number }).width ?? 0),
  )
  return String((sorted[0] as { url?: string }).url ?? '')
}

function textRuns(node: unknown): string {
  if (!node || typeof node !== 'object') return ''
  const n = node as Record<string, unknown>
  if (typeof n.simpleText === 'string') return n.simpleText
  if (Array.isArray(n.runs)) {
    return n.runs.map((r) => (r as { text?: string }).text ?? '').join('')
  }
  if (typeof n.label === 'string') return n.label
  if (typeof n.content === 'string') return n.content
  return ''
}

function extractFromVideoRenderer(vr: Record<string, unknown>, now: number): ParsedVideoItem | null {
  const videoId = String(vr.videoId ?? '')
  if (!videoId) return null

  const title = textRuns(vr.title) || textRuns(vr.headline)
  const viewText =
    textRuns(vr.viewCountText) ||
    textRuns(vr.shortViewCountText) ||
    textRuns((vr.viewCountText as { accessibility?: { accessibilityData?: { label?: string } } })?.accessibility?.accessibilityData?.label)

  let publishedAt = parseRelativeDate(textRuns(vr.publishedTimeText), now)
  const lengthText = textRuns(vr.lengthText)
  const duration =
    parseDurationToSeconds(lengthText) ?? extractDurationSeconds(vr)

  const nav = vr.navigationEndpoint as Record<string, unknown> | undefined
  const webCmd = nav?.commandMetadata as { webCommandMetadata?: { url?: string } } | undefined
  const url = webCmd?.webCommandMetadata?.url ?? ''
  const isShort =
    url.includes('/shorts/') ||
    Boolean((nav as { reelWatchEndpoint?: unknown })?.reelWatchEndpoint) ||
    (duration !== null && duration > 0 && duration <= 60 && !url.includes('/watch'))

  const thumbs =
    (vr.thumbnail as { thumbnails?: unknown })?.thumbnails ??
    (vr.richThumbnail as { movingThumbnailRenderer?: { movingThumbnailDetails?: { thumbnails?: unknown } } })
      ?.movingThumbnailRenderer?.movingThumbnailDetails?.thumbnails

  return {
    videoId,
    title: title || videoId,
    publishedAt,
    viewCount: parseViewCount(viewText),
    thumbnailUrl: pickThumb(thumbs) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    isShort,
    durationSeconds: duration,
  }
}

function extractFromLockup(lockup: Record<string, unknown>, now: number): ParsedVideoItem | null {
  const contentId = String(lockup.contentId ?? '')
  const contentType = String(lockup.contentType ?? '')
  if (!contentId) return null

  // Skip non-video lockups
  if (contentType && !contentType.includes('VIDEO') && !contentType.includes('SHORT')) {
    // still allow if looks like video id
    if (!/^[\w-]{11}$/.test(contentId)) return null
  }

  const meta = lockup.metadata as Record<string, unknown> | undefined
  const lockupMeta = (meta?.lockupMetadataViewModel ?? meta) as Record<string, unknown> | undefined
  const title =
    textRuns(lockupMeta?.title) ||
    textRuns((lockupMeta?.metadata as Record<string, unknown>)?.title) ||
    contentId

  // metadata rows often hold views + published
  let viewCount = 0
  let publishedAt: number | null = null
  const rows =
    (lockupMeta?.metadata as { contentMetadataViewModel?: { metadataRows?: unknown[] } })
      ?.contentMetadataViewModel?.metadataRows ??
    (lockupMeta?.contentMetadata as { metadataRows?: unknown[] })?.metadataRows ??
    []

  const rowTexts: string[] = []
  walk(rows, (node) => {
    const t = textRuns(node)
    if (t && (t.includes('view') || t.includes('ago') || t.includes('görüntüleme') || /\d/.test(t))) {
      rowTexts.push(t)
    }
    if (typeof node.content === 'string') rowTexts.push(node.content)
  })

  for (const t of rowTexts) {
    if (/view|görüntüleme|izlenme/i.test(t)) viewCount = Math.max(viewCount, parseViewCount(t))
    if (/ago/i.test(t) || /önce/i.test(t)) {
      const d = parseRelativeDate(t, now)
      if (d) publishedAt = d
    }
  }

  // Also scan accessibility labels
  walk(lockup, (node) => {
    const label =
      (node.accessibility as { accessibilityData?: { label?: string } })?.accessibilityData?.label ||
      (node.accessibilityData as { label?: string })?.label
    if (typeof label === 'string' && label.length < 300) {
      if (/view/i.test(label)) viewCount = Math.max(viewCount, parseViewCount(label))
      if (/ago/i.test(label)) {
        const d = parseRelativeDate(label, now)
        if (d) publishedAt = d
      }
    }
  })

  const durationSeconds = extractDurationSeconds(lockup)

  const isShort =
    contentType.includes('SHORT') ||
    JSON.stringify(lockup.rendererContext ?? {}).includes('shorts') ||
    JSON.stringify(lockup.onTap ?? {}).includes('/shorts/') ||
    (durationSeconds != null && durationSeconds > 0 && durationSeconds <= 60)

  const thumbs: unknown[] = []
  walk(lockup, (node) => {
    if (Array.isArray(node.sources)) {
      for (const s of node.sources) {
        if (s && typeof s === 'object' && 'url' in (s as object)) thumbs.push(s)
      }
    }
    if (Array.isArray(node.thumbnails)) thumbs.push(...node.thumbnails)
  })

  return {
    videoId: contentId,
    title,
    publishedAt,
    viewCount,
    thumbnailUrl: pickThumb(thumbs) || `https://i.ytimg.com/vi/${contentId}/hqdefault.jpg`,
    isShort,
    durationSeconds,
  }
}

function findContinuation(data: unknown): string | null {
  let token: string | null = null
  walk(data, (node) => {
    if (token) return
    if (node.continuationItemRenderer) {
      const cir = node.continuationItemRenderer as Record<string, unknown>
      const ep =
        (cir.continuationEndpoint as Record<string, unknown>) ||
        ((cir.button as Record<string, unknown>)?.buttonRenderer as Record<string, unknown>)
          ?.command
      const cont =
        (ep as { continuationCommand?: { token?: string } })?.continuationCommand?.token ||
        (cir.continuationEndpoint as { continuationCommand?: { token?: string } })?.continuationCommand
          ?.token
      if (cont) token = cont
    }
    if (typeof node.token === 'string' && node.token.length > 50 && node.clickTrackingParams) {
      // sometimes nested differently
    }
  })
  return token
}

export function extractVideosFromBrowseData(data: unknown, now = Date.now()): ParsedVideoItem[] {
  const out: ParsedVideoItem[] = []
  const seen = new Set<string>()

  walk(data, (node) => {
    if (node.videoRenderer && typeof node.videoRenderer === 'object') {
      const item = extractFromVideoRenderer(node.videoRenderer as Record<string, unknown>, now)
      if (item && !seen.has(item.videoId)) {
        seen.add(item.videoId)
        out.push(item)
      }
    }
    if (node.gridVideoRenderer && typeof node.gridVideoRenderer === 'object') {
      const item = extractFromVideoRenderer(node.gridVideoRenderer as Record<string, unknown>, now)
      if (item && !seen.has(item.videoId)) {
        seen.add(item.videoId)
        out.push(item)
      }
    }
    if (node.compactVideoRenderer && typeof node.compactVideoRenderer === 'object') {
      const item = extractFromVideoRenderer(node.compactVideoRenderer as Record<string, unknown>, now)
      if (item && !seen.has(item.videoId)) {
        seen.add(item.videoId)
        out.push(item)
      }
    }
    if (node.lockupViewModel && typeof node.lockupViewModel === 'object') {
      const item = extractFromLockup(node.lockupViewModel as Record<string, unknown>, now)
      if (item && !seen.has(item.videoId)) {
        seen.add(item.videoId)
        out.push(item)
      }
    }
    if (node.richItemRenderer && typeof node.richItemRenderer === 'object') {
      const content = (node.richItemRenderer as { content?: unknown }).content
      if (content) {
        // handled by walk into children
      }
    }
  })

  return out
}

export function parseYtInitialDataFromHtml(html: string): {
  data: unknown | null
  clientVersion: string | null
  apiKey: string | null
} {
  let data: unknown | null = null
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = ']
  for (const marker of markers) {
    const idx = html.indexOf(marker)
    if (idx === -1) continue
    const start = idx + marker.length
    const end = html.indexOf(';</', start)
    const end2 = html.indexOf(';var ', start)
    const end3 = html.indexOf(';</script>', start)
    const cut = Math.min(
      ...[end, end2, end3].filter((n) => n > start),
    )
    if (!Number.isFinite(cut) || cut <= start) continue
    const jsonText = html.slice(start, cut).trim().replace(/;$/, '')
    try {
      data = JSON.parse(jsonText)
      break
    } catch {
      // try next
    }
  }

  const verMatch =
    html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) ||
    html.match(/clientVersion":"([^"]+)"/)
  const keyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)

  return {
    data,
    clientVersion: verMatch?.[1] ?? null,
    apiKey: keyMatch?.[1] ?? null,
  }
}

export function parseChannelVideosPage(html: string, now = Date.now()): PageParseResult {
  const { data, clientVersion, apiKey } = parseYtInitialDataFromHtml(html)
  if (!data) {
    return { videos: [], continuation: null, clientVersion, apiKey }
  }
  return {
    videos: extractVideosFromBrowseData(data, now),
    continuation: findContinuation(data),
    clientVersion,
    apiKey,
  }
}

export function parseBrowseResponse(json: unknown, now = Date.now()): PageParseResult {
  return {
    videos: extractVideosFromBrowseData(json, now),
    continuation: findContinuation(json),
    clientVersion: null,
    apiKey: null,
  }
}
