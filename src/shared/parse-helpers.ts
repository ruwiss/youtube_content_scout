/** Parse YouTube view strings: "1.2M views", "12,345 views", "1.2 Mn görüntüleme" */
export function parseViewCount(text: string | undefined | null): number {
  if (!text) return 0
  const cleaned = text
    .replace(/görüntüleme|views?|view|izlenme/gi, '')
    .replace(/watching|watching now/gi, '')
    .trim()

  const m = cleaned.match(/([\d.,]+)\s*([KMBTkmbt]|[Bb]n|[Mm]n)?/)
  if (!m) {
    const digits = cleaned.replace(/[^\d]/g, '')
    return digits ? Number(digits) : 0
  }

  let num = parseFloat(m[1].replace(/,/g, ''))
  if (Number.isNaN(num)) return 0

  const suffix = (m[2] || '').toUpperCase()
  if (suffix === 'K') num *= 1_000
  else if (suffix === 'M' || suffix === 'MN') num *= 1_000_000
  else if (suffix === 'B' || suffix === 'BN' || suffix === 'T') num *= 1_000_000_000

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

/** Parse relative English/Turkish dates from YouTube. */
export function parseRelativeDate(text: string | undefined | null, now = Date.now()): number | null {
  if (!text) return null
  let lower = text
    .toLowerCase()
    .replace(/streamed\s+|premiered\s+|yayınlandı\s*|canlı\s*/g, '')
    .trim()

  if (lower.includes('just now') || lower === 'now' || lower.includes('az önce')) return now

  // English: "3 days ago"
  let m = lower.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/)
  if (m) {
    const amount = Number(m[1])
    const ms = UNIT_MS[m[2]] ?? UNIT_MS[m[2] + 's']
    if (ms) return now - amount * ms
  }

  // Turkish: "3 gün önce", "2 saat önce", "1 hafta önce"
  m = lower.match(/(\d+)\s*(saniye|dakika|dk|saat|sa|gün|hafta|ay|yıl)\s*önce/)
  if (m) {
    const amount = Number(m[1])
    const u = m[2]
    const map: Record<string, number> = {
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
    const ms = map[u]
    if (ms) return now - amount * ms
  }

  return null
}

export function parseDurationToSeconds(text: string | undefined | null): number | null {
  if (!text) return null
  const parts = text.trim().split(':').map((p) => Number(p))
  if (parts.some((n) => Number.isNaN(n))) return null
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 1) return parts[0]
  return null
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

export function jitter(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}
