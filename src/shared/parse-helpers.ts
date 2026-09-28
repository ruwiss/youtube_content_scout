/** Compact view/count token like "91 B", "1.2M", "5,5 Mn" — no surrounding sentence. */
export function isCompactCountText(text: string): boolean {
  return /^\s*[\d.,]+\s*(k|m|b|t|mn|bn|bin)?\s*$/i.test(text.replace(/\u00a0|\u202f|\u2009/g, ' '))
}

function parseLocaleNumber(raw: string, turkish: boolean): number {
  const s = raw.trim()
  if (!s) return NaN

  const commaDecimal = /^\d{1,3},\d{1,2}$/.test(s)
  const dotDecimal = /^\d{1,3}\.\d{1,2}$/.test(s)

  let normalized = s
  if (commaDecimal) {
    normalized = s.replace(',', '.')
  } else if (turkish && /\.\d{3}(\.|$)/.test(s)) {
    // 1.234.567
    normalized = s.replace(/\./g, '').replace(',', '.')
  } else if (turkish && /^\d{1,3},\d{1,2}$/.test(s)) {
    normalized = s.replace(',', '.')
  } else if (!dotDecimal && s.includes(',') && /,\d{3}(,|$)/.test(s)) {
    // 12,345,678
    normalized = s.replace(/,/g, '')
  } else if (s.includes(',') && !s.includes('.')) {
    normalized = turkish || commaDecimal ? s.replace(',', '.') : s.replace(/,/g, '')
  } else {
    normalized = s.replace(/,/g, '')
  }

  const n = parseFloat(normalized)
  return Number.isFinite(n) ? n : NaN
}

/**
 * Parse YouTube view strings.
 * EN: "1.2M views", "12,345 views"
 * TR: "91 B görüntüleme" (B = bin), "5,5 Mn görüntüleme", "1,2 milyon"
 */
export function parseViewCount(text: string | undefined | null): number {
  if (!text) return 0
  const spaced = text.replace(/\u00a0|\u202f|\u2009/g, ' ')
  const turkish = /görüntüleme|izlenme|\bbin\b|milyon|milyar/i.test(spaced)

  const cleaned = spaced
    .replace(/görüntüleme|izlenme|watching now|watching|views?|view/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  let wordMul = 1
  if (/milyar|billion/i.test(cleaned)) wordMul = 1_000_000_000
  else if (/milyon|million/i.test(cleaned)) wordMul = 1_000_000
  else if (/\bbin\b/i.test(cleaned)) wordMul = 1_000

  const m = cleaned.match(/([\d.,]+)\s*([KMBTkmbt]|BN|MN|bn|mn)?/)
  if (!m) {
    const digits = cleaned.replace(/[^\d]/g, '')
    return digits ? Number(digits) * wordMul : 0
  }

  let num = parseLocaleNumber(m[1], turkish)
  if (Number.isNaN(num)) return 0

  let suffix = (m[2] || '').toUpperCase()
  // Turkish compact: "91 B" = 91 bin, not 91 billion
  if (turkish && suffix === 'B') suffix = 'K'

  if (suffix === 'K') num *= 1_000
  else if (suffix === 'M' || suffix === 'MN') num *= 1_000_000
  else if (suffix === 'B' || suffix === 'BN' || suffix === 'T') num *= 1_000_000_000
  else num *= wordMul

  return Math.round(num)
}

const UNIT_MS: Record<string, number> = {
  second: 1000,
  seconds: 1000,
  minute: 60_000,
  minutes: 60_000,
  hour: 3_600_000,
  hours: 3_600_000,
  day: 86_400_000,
  days: 86_400_000,
  week: 7 * 86_400_000,
  weeks: 7 * 86_400_000,
  month: 30 * 86_400_000,
  months: 30 * 86_400_000,
  year: 365 * 86_400_000,
  years: 365 * 86_400_000,
}

const TR_UNITS: Record<string, number> = {
  saniye: UNIT_MS.second,
  dakika: UNIT_MS.minute,
  dk: UNIT_MS.minute,
  saat: UNIT_MS.hour,
  sa: UNIT_MS.hour,
  gün: UNIT_MS.day,
  hafta: UNIT_MS.week,
  ay: UNIT_MS.month,
  yıl: UNIT_MS.year,
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0, oca: 0, ocak: 0,
  feb: 1, february: 1, sub: 1, 'şub': 1, subat: 1, 'şubat': 1,
  mar: 2, march: 2, mart: 2,
  apr: 3, april: 3, nis: 3, nisan: 3,
  may: 4, mayis: 4, 'mayı': 4, 'mayıs': 4,
  jun: 5, june: 5, haz: 5, haziran: 5,
  jul: 6, july: 6, tem: 6, temmuz: 6,
  aug: 7, august: 7, agu: 7, 'ağu': 7, agustos: 7, 'ağustos': 7,
  sep: 8, sept: 8, september: 8, eyl: 8, eylul: 8, 'eylül': 8,
  oct: 9, october: 9, eki: 9, ekim: 9,
  nov: 10, november: 10, kas: 10, kasim: 10, 'kasım': 10,
  dec: 11, december: 11, ara: 11, aralik: 11, 'aralık': 11,
}

function parseAbsoluteDate(text: string, now: number): number | null {
  const lower = text.toLowerCase()

  // 2026-08-09 or 2026/08/09
  let m = lower.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (m) {
    const d = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    if (Number.isFinite(d)) return d
  }

  // 09.08.2026 or 9/8/2026 (day-first, TR/EU)
  m = lower.match(/\b(\d{1,2})[./](\d{1,2})[./](20\d{2})\b/)
  if (m) {
    const d = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
    if (Number.isFinite(d)) return d
  }

  // 9 Aug 2026 / Aug 9, 2026 / 9 Ağu 2026 / 9 Ağu
  const monthNames = Object.keys(MONTH_INDEX).sort((a, b) => b.length - a.length).join('|')
  const monthRe = new RegExp(
    String.raw`\b(?:(\d{1,2})\s+(${monthNames})\.?(?:\s+(\d{4}))?|(${monthNames})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?)\b`,
    'i',
  )
  m = lower.match(monthRe)
  if (m) {
    const day = Number(m[1] || m[5])
    const mon = MONTH_INDEX[(m[2] || m[4] || '').toLowerCase()]
    let year = Number(m[3] || m[6]) || new Date(now).getUTCFullYear()
    if (mon == null || !day) return null
    let t = Date.UTC(year, mon, day)
    if (t > now + 2 * 86_400_000) t = Date.UTC(year - 1, mon, day)
    return t
  }

  return null
}

function parseRelativeOnly(lower: string, now: number): number | null {
  if (
    lower.includes('just now') ||
    lower === 'now' ||
    lower.includes('az önce') ||
    lower.includes('az once')
  ) {
    return now
  }
  if (/\b(today|bugün|bugun)\b/.test(lower)) return now - 60 * 60 * 1000
  if (/\b(yesterday|dün|dun)\b/.test(lower)) return now - 86_400_000

  // English: "3 days ago", "an hour ago"
  let m = lower.match(/(\d+)\s+(seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\s+ago/)
  if (m) {
    const amount = Number(m[1])
    const unit = m[2].replace(/s$/, '')
    const mapped =
      unit === 'min' || unit === 'mins' ? UNIT_MS.minute :
      unit === 'hr' || unit === 'hrs' ? UNIT_MS.hour :
      UNIT_MS[unit] ?? UNIT_MS[unit + 's']
    if (mapped) return now - amount * mapped
  }

  m = lower.match(/\b(an?)\s+(second|minute|hour|day|week|month|year)s?\s+ago/)
  if (m) {
    const ms = UNIT_MS[m[2]] ?? UNIT_MS[m[2] + 's']
    if (ms) return now - ms
  }

  // Turkish: "3 gün önce", "2 saat önce", "bir hafta önce"
  m = lower.match(/(\d+)\s*(saniye|dakika|dk|saat|sa|gün|hafta|ay|yıl)\s*önce/)
  if (m) {
    const ms = TR_UNITS[m[2]]
    if (ms) return now - Number(m[1]) * ms
  }

  m = lower.match(/\bbir\s*(saniye|dakika|saat|gün|hafta|ay|yıl)\s*önce/)
  if (m) {
    const ms = TR_UNITS[m[1]]
    if (ms) return now - ms
  }

  // YouTube compact: "1d ago", "2w ago", "1mo ago", "4h ago", "30m ago"
  m = lower.match(/(\d+)\s*(mo|sec|min|hr|yr|s|m|h|d|w|y)\s*ago\b/)
  if (m) {
    const unit = m[2]
    const ms =
      unit === 'mo' ? UNIT_MS.month :
      unit === 'sec' || unit === 's' ? UNIT_MS.second :
      unit === 'min' || unit === 'm' ? UNIT_MS.minute :
      unit === 'hr' || unit === 'h' ? UNIT_MS.hour :
      unit === 'd' ? UNIT_MS.day :
      unit === 'w' ? UNIT_MS.week :
      unit === 'yr' || unit === 'y' ? UNIT_MS.year :
      0
    if (ms) return now - Number(m[1]) * ms
  }

  // Turkish compact: "2 hf. önce", "3 sa. önce", "5 dk. önce"
  m = lower.match(/(\d+)\s*(sn|dk|sa|gün|gun|hf|hafta|ay|yıl|yil)\.?\s*önce/)
  if (m) {
    const unit = m[2] === 'gun' ? 'gün' : m[2] === 'yil' ? 'yıl' : m[2] === 'hf' ? 'hafta' : m[2] === 'sn' ? 'saniye' : m[2]
    const ms = TR_UNITS[unit]
    if (ms) return now - Number(m[1]) * ms
  }

  return null
}

function normalizeDateText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\u00a0|\u202f|\u2009/g, ' ')
    .replace(
      /streamed\s+|premiered\s+|published\s+|uploaded\s+|posted\s+|yayınlandı\s*|canlı\s*|yayinlandi\s*/g,
      '',
    )
    .trim()
}

/** Parse relative English/Turkish dates from YouTube. */
export function parseRelativeDate(
  text: string | undefined | null,
  now = Date.now(),
  opts?: { allowAbsolute?: boolean },
): number | null {
  if (!text) return null
  const lower = normalizeDateText(text)
  const relative = parseRelativeOnly(lower, now)
  if (relative != null) return relative
  if (opts?.allowAbsolute === false) return null
  return parseAbsoluteDate(lower, now)
}

/**
 * Pick the best publish timestamp from candidate strings.
 * Relative phrases win; absolute dates only from short tokens (not titles).
 */
function dateSpecificity(text: string): number {
  if (
    /\b(seconds?|minutes?|hours?|days?|weeks?|months?|years?|saniye|dakika|saat|gün|hafta|yıl)\b/i.test(
      text,
    )
  ) {
    return 2
  }
  if (/ago|önce/.test(text)) return 1
  return 0
}

export function pickPublishedAt(
  texts: Array<string | null | undefined>,
  now = Date.now(),
): number | null {
  let absolute: number | null = null
  const ranked = texts
    .filter((t): t is string => Boolean(t && t.trim()))
    .sort((a, b) => dateSpecificity(b) - dateSpecificity(a))
  for (const raw of ranked) {
    const lower = normalizeDateText(raw)
    if (!lower) continue
    const rel = parseRelativeOnly(lower, now)
    if (rel != null) return rel
    if (raw.trim().length <= 48) {
      const abs = parseAbsoluteDate(lower, now)
      if (abs != null) absolute = abs
    }
  }
  return absolute
}

const DURATION_CLOCK = /^\d{1,2}:\d{2}(:\d{2})?$/

function parseSpokenDuration(text: string): number | null {
  const lower = text.toLowerCase().replace(/\u00a0|\u202f|\u2009/g, ' ')
  if (/live|premiere|upcoming|shorts|canlı/i.test(lower) && !/\d/.test(lower)) return null
  const h = lower.match(/(\d+)\s*(hours?|hrs?|saat)/)
  const m = lower.match(/(\d+)\s*(minutes?|mins?|dakika|dk)\b/)
  const s = lower.match(/(\d+)\s*(seconds?|secs?|saniye)/)
  if (!h && !m && !s) return null
  const total =
    (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0)
  return total > 0 ? total : null
}

/** YouTube Shorts can be up to 3 minutes — hide these with the Shorts toggle. */
export const SHORT_MAX_SECONDS = 180

/** Pull lengthSeconds from a watch page / player HTML blob. */
export function parseLengthSecondsFromHtml(html: string): number | null {
  if (!html) return null
  const marker = 'ytInitialPlayerResponse'
  const idx = html.indexOf(marker)
  if (idx !== -1) {
    const brace = html.indexOf('{', idx)
    if (brace !== -1) {
      const slice = html.slice(brace, brace + 200_000)
      const m =
        slice.match(/"lengthSeconds"\s*:\s*"(\d+)"/) || slice.match(/"lengthSeconds"\s*:\s*(\d+)/)
      if (m) {
        const n = Number(m[1])
        if (Number.isFinite(n) && n > 0 && n < 24 * 3600) return n
      }
    }
  }
  const m =
    html.match(/"lengthSeconds"\s*:\s*"(\d+)"/) || html.match(/"lengthSeconds"\s*:\s*(\d+)/)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) && n > 0 && n < 24 * 3600 ? n : null
}

export function titleLooksLikeShort(title: string | undefined | null): boolean {
  if (!title) return false
  return /#shorts?\b|#shortsvideo|#youtubeshorts|#ytshorts|#reels\b|\[shorts?\]|\bshorts\s*video\b/i.test(
    title,
  )
}

export function parseDurationToSeconds(text: string | undefined | null): number | null {
  if (!text) return null
  const t = text.trim().replace(/\u00a0|\u202f|\u2009/g, ' ')
  if (!t || /^(live|premiere|upcoming|shorts|canlı)$/i.test(t)) return null
  if (DURATION_CLOCK.test(t)) {
    const parts = t.split(':').map((p) => Number(p))
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if (parts.length === 2) return parts[0] * 60 + parts[1]
  }
  return parseSpokenDuration(t)
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export function jitter(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}
