import { t } from './i18n'

/** Collapse accidental "Name Name" / word-doubled titles from YouTube DOM. */
export function dedupeChannelName(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim()
  if (!s) return s

  // Exact phrase twice: "Foo Bar Foo Bar"
  const phrase = s.match(/^(.+?)\s+\1$/i)
  if (phrase) return phrase[1].trim()

  // Word-wise half duplicate
  const words = s.split(' ')
  if (words.length >= 2 && words.length % 2 === 0) {
    const half = words.length / 2
    const a = words.slice(0, half).join(' ')
    const b = words.slice(half).join(' ')
    if (a.toLowerCase() === b.toLowerCase()) return a
  }

  return s
}

/** Prefer a human handle line over raw UC id. */
export function channelSecondaryLabel(channel: {
  channelId: string
  url?: string
  handle?: string
}): string {
  if (channel.handle) {
    const h = channel.handle.startsWith('@') ? channel.handle : `@${channel.handle}`
    return h
  }
  const url = channel.url || ''
  // Full handle segment — not \w (truncates on non-ASCII)
  const m = url.match(/youtube\.com\/(@[^/?#]+)/i)
  if (m) {
    try {
      return `@${decodeURIComponent(m[1].replace(/^@/, ''))}`
    } catch {
      return m[1]
    }
  }
  if (channel.channelId.startsWith('@')) return channel.channelId
  if (channel.channelId.startsWith('UC')) return t().youtubeChannel
  return channel.channelId
}

export function avatarLetter(name: string): string {
  const t = name.replace(/^@/, '').trim()
  return (t[0] || '?').toUpperCase()
}
