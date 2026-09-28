import {
  isCompactCountText,
  parseDurationToSeconds,
  parseRelativeDate,
  parseViewCount,
  pickPublishedAt,
  SHORT_MAX_SECONDS,
  titleLooksLikeShort,
} from '../shared/parse-helpers'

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

function takeDuration(text: string | undefined | null): number | null {
  const d = parseDurationToSeconds(text)
  return d != null && d > 0 && d < 24 * 3600 ? d : null
}

function overlayDuration(root: unknown): number | null {
  let found: number | null = null
  walk(root, (node) => {
    if (found != null) return
    const overlay = node.thumbnailBottomOverlayViewModel as
      | { badges?: Array<{ thumbnailBadgeViewModel?: { text?: unknown } }> }
      | undefined
    if (!overlay?.badges) return
    for (const b of overlay.badges) {
      const badge = b.thumbnailBadgeViewModel
      if (!badge) continue
      const raw = typeof badge.text === 'string' ? badge.text : textRuns(badge.text)
      const d = takeDuration(raw)
      if (d != null) {
        found = d
        return
      }
    }
  })
  return found
}

function extractDurationSeconds(root: unknown): number | null {
  const fromOverlay = overlayDuration(root)
  if (fromOverlay != null) return fromOverlay

  let found: number | null = null
  walk(root, (node) => {
    if (found != null) return
    if (node.lengthText) {
      const d = takeDuration(textRuns(node.lengthText)) ?? takeDuration(accessibilityLabel(node.lengthText))
      if (d != null) {
        found = d
        return
      }
    }
    if (node.thumbnailOverlayTimeStatusRenderer) {
      const ov = node.thumbnailOverlayTimeStatusRenderer as Record<string, unknown>
      const d = takeDuration(textRuns(ov.text)) ?? takeDuration(accessibilityLabel(ov))
      if (d != null) {
        found = d
        return
      }
    }
    if (node.thumbnailBadgeViewModel && typeof node.thumbnailBadgeViewModel === 'object') {
      const badge = node.thumbnailBadgeViewModel as Record<string, unknown>
      const a11y =
        ((badge.rendererContext as { accessibilityContext?: { label?: string } } | undefined)
          ?.accessibilityContext?.label)
      const d =
        takeDuration(typeof badge.text === 'string' ? badge.text : textRuns(badge.text)) ||
        takeDuration(textRuns(badge.badgeText)) ||
        takeDuration(accessibilityLabel(badge)) ||
        takeDuration(a11y)
      if (d != null) {
        found = d
        return
      }
    }
    for (const key of ['lengthInSeconds', 'lengthSeconds', 'lengthInSecondsText'] as const) {
      if (typeof node[key] === 'string' || typeof node[key] === 'number') {
        const n = Number(node[key])
        if (Number.isFinite(n) && n > 0 && n < 24 * 3600) {
          found = Math.floor(n)
          return
        }
      }
    }
    const asText =
      (typeof node.text === 'string' ? node.text : textRuns(node.text)) ||
      (typeof node.content === 'string' ? node.content : '') ||
      (typeof node.badgeText === 'string' ? node.badgeText : textRuns(node.badgeText))
    if (asText && /^\d{1,2}:\d{2}(:\d{2})?$/.test(asText.trim())) {
      const d = takeDuration(asText)
      if (d != null) found = d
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

function accessibilityLabel(node: unknown): string {
  if (!node || typeof node !== 'object') return ''
  const n = node as Record<string, unknown>
  if (typeof n.accessibilityLabel === 'string') return n.accessibilityLabel
  if (typeof n.accessibilityText === 'string') return n.accessibilityText
  const a11y =
    (n.accessibility as { accessibilityData?: { label?: string } } | undefined)?.accessibilityData
      ?.label || (n.accessibilityData as { label?: string } | undefined)?.label
  return typeof a11y === 'string' ? a11y : ''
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
  return accessibilityLabel(n)
}

function looksLikeDateText(text: string): boolean {
  return /ago|önce|yesterday|today|dün|bugün|bugun|just now|streamed|premiered|published|uploaded|posted|20\d{2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|oca|şub|subat|nis|mayıs|haz|tem|ağu|eyl|eki|kas|ara/i.test(
    text,
  )
}

function thumbsAreVertical(thumbs: unknown[]): boolean {
  return thumbs.some((t) => {
    if (!t || typeof t !== 'object') return false
    const w = Number((t as { width?: number }).width)
    const h = Number((t as { height?: number }).height)
    return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > w * 1.15
  })
}

function detectIsShort(
  root: unknown,
  duration: number | null,
  extra = '',
  title = '',
): boolean {
  if (titleLooksLikeShort(title)) return true
  if (duration != null && duration > 0 && duration <= SHORT_MAX_SECONDS) return true
  const blob = `${extra} ${JSON.stringify(root)}`
  return (
    /\/shorts\//i.test(blob) ||
    /reelWatchEndpoint/i.test(blob) ||
    /LOCKUP_CONTENT_TYPE_SHORT/i.test(blob) ||
    /shortsLockupViewModel/i.test(blob) ||
    /"contentType"\s*:\s*"SHORT/i.test(blob) ||
    /THUMBNAIL_OVERLAY_BADGE_STYLE_SHORTS/i.test(blob) ||
    /BADGE_STYLE_TYPE_SHORTS/i.test(blob)
  )
}

function collectDateFieldTexts(root: unknown): string[] {
  const out: string[] = []
  walk(root, (node) => {
    if (node.publishedTimeText) {
      out.push(textRuns(node.publishedTimeText), accessibilityLabel(node.publishedTimeText))
    }
    if (node.dateText) {
      out.push(textRuns(node.dateText), accessibilityLabel(node.dateText))
    }
    if (typeof node.publishDate === 'string') out.push(node.publishDate)
    if (typeof node.publishedTime === 'string') out.push(node.publishedTime)
    if (typeof node.publishedAt === 'string') out.push(node.publishedAt)
  })
  return out.filter(Boolean)
}

function extractFromVideoRenderer(vr: Record<string, unknown>, now: number): ParsedVideoItem | null {
  const videoId = String(vr.videoId ?? '')
  if (!videoId) return null

  const title = textRuns(vr.title) || textRuns(vr.headline)
  const viewText =
    textRuns(vr.viewCountText) ||
    textRuns(vr.shortViewCountText) ||
    accessibilityLabel(vr.viewCountText) ||
    accessibilityLabel(vr.shortViewCountText)

  const publishedAt = pickPublishedAt(
    [
      textRuns(vr.publishedTimeText),
      accessibilityLabel(vr.publishedTimeText),
      textRuns(vr.dateText),
      typeof vr.publishDate === 'string' ? vr.publishDate : '',
    ],
    now,
  )
  const lengthText = textRuns(vr.lengthText)
  const duration =
    parseDurationToSeconds(lengthText) ?? extractDurationSeconds(vr)

  const nav = vr.navigationEndpoint as Record<string, unknown> | undefined
  const webCmd = nav?.commandMetadata as { webCommandMetadata?: { url?: string } } | undefined
  const url = webCmd?.webCommandMetadata?.url ?? ''
  const isShort = detectIsShort(vr, duration, url, title)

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
  const dateCandidates: string[] = collectDateFieldTexts(lockup)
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
    if (/view|görüntüleme|izlenme/i.test(t) || isCompactCountText(t)) {
      viewCount = Math.max(viewCount, parseViewCount(t))
    }
    if (looksLikeDateText(t)) dateCandidates.push(t)
  }

  // Accessibility labels: relative phrases only (titles often contain years)
  walk(lockup, (node) => {
    const label = accessibilityLabel(node)
    if (typeof label === 'string' && label.length < 300) {
      if (/view|görüntüleme|izlenme/i.test(label) || isCompactCountText(label)) {
        viewCount = Math.max(viewCount, parseViewCount(label))
      }
      const rel = parseRelativeDate(label, now, { allowAbsolute: false })
      if (rel != null) dateCandidates.unshift(label)
    }
  })

  const publishedAt = pickPublishedAt(dateCandidates, now)

  const durationSeconds = extractDurationSeconds(lockup)
  const tapBlob = JSON.stringify(lockup.onTap ?? {})

  const thumbs: unknown[] = []
  walk(lockup, (node) => {
    if (Array.isArray(node.sources)) {
      for (const s of node.sources) {
        if (s && typeof s === 'object' && 'url' in (s as object)) thumbs.push(s)
      }
    }
    if (Array.isArray(node.thumbnails)) thumbs.push(...node.thumbnails)
  })

  const isShort =
    contentType.includes('SHORT') ||
    thumbsAreVertical(thumbs) ||
    detectIsShort(lockup, durationSeconds, tapBlob, title)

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
    if (node.shortsLockupViewModel && typeof node.shortsLockupViewModel === 'object') {
      const sl = node.shortsLockupViewModel as Record<string, unknown>
      const blob = JSON.stringify(sl)
      const id =
        blob.match(/\/shorts\/([\w-]{11})/)?.[1] ||
        blob.match(/"videoId":"([\w-]{11})"/)?.[1]
      if (id && !seen.has(id)) {
        seen.add(id)
        const title =
          textRuns(sl.overlayMetadata) ||
          textRuns((sl.headline as Record<string, unknown> | undefined) ?? {}) ||
          id
        out.push({
          videoId: id,
          title,
          publishedAt: pickPublishedAt([blob], now),
          viewCount: 0,
          thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          isShort: true,
          durationSeconds: extractDurationSeconds(sl),
        })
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
