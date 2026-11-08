import { useState } from 'react'
import type { ChannelRow } from '../shared/types'
import { avatarLetter, channelSecondaryLabel } from '../shared/channel-display'
import { formatCompact, formatRelativeTime } from '../shared/format'
import { t } from '../shared/i18n'

function statusLabel(c: ChannelRow): { text: string; cls: string } {
  const copy = t()
  if (!c.enabled) return { text: copy.statusOff, cls: 'pending' }
  if (c.feedStatus === 'ok') return { text: copy.statusOk, cls: 'ok' }
  if (c.feedStatus === 'error') return { text: copy.statusError, cls: 'error' }
  return { text: copy.statusPending, cls: 'pending' }
}

/** Trim, drop empties and case-insensitive duplicates, keep first spelling. */
export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    const tag = raw.trim()
    const key = tag.toLocaleLowerCase()
    if (!tag || seen.has(key)) continue
    seen.add(key)
    out.push(tag)
  }
  return out
}

function TagEditor({
  channel,
  onSetTags,
}: {
  channel: ChannelRow
  onSetTags: (channelId: string, tags: string[]) => void
}) {
  const copy = t()
  const [draft, setDraft] = useState('')
  const tags = channel.tags ?? []

  const add = () => {
    const next = normalizeTags([...tags, draft])
    setDraft('')
    if (next.length !== tags.length) onSetTags(channel.channelId, next)
  }

  return (
    <div className="tag-editor" role="group" aria-label={copy.tagsAria(channel.name)}>
      {tags.map((tag) => (
        <span key={tag} className="tag-chip">
          {tag}
          <button
            type="button"
            className="tag-remove"
            aria-label={copy.tagRemoveAria(tag, channel.name)}
            title={copy.tagRemoveAria(tag, channel.name)}
            onClick={() =>
              onSetTags(
                channel.channelId,
                tags.filter((x) => x !== tag),
              )
            }
          >
            ×
          </button>
        </span>
      ))}
      <input
        className="tag-input"
        value={draft}
        placeholder={copy.tagAddPlaceholder}
        aria-label={copy.tagAddAria(channel.name)}
        maxLength={32}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add()
          }
        }}
        onBlur={() => {
          if (draft.trim()) add()
        }}
      />
    </div>
  )
}

interface Props {
  channel: ChannelRow
  onToggle: (c: ChannelRow) => void
  onSetTags: (channelId: string, tags: string[]) => void
}

export function ChannelListRow({ channel: c, onToggle, onSetTags }: Props) {
  const copy = t()
  const st = statusLabel(c)
  const secondary = channelSecondaryLabel(c)
  const openUrl = c.handle
    ? `https://www.youtube.com/${c.handle}`
    : c.url || `https://www.youtube.com/channel/${c.channelId}`

  const stats: string[] = []
  stats.push(
    c.lastUploadAt ? copy.channelLastUpload(formatRelativeTime(c.lastUploadAt)) : copy.channelNoUploads,
  )
  if (c.avgViews != null && c.medianViews != null) {
    stats.push(copy.channelAvgViews(formatCompact(c.avgViews), formatCompact(c.medianViews)))
  }
  if (c.subscriberCount != null) stats.push(copy.channelSubs(formatCompact(c.subscriberCount)))

  return (
    <div
      className={`channel-row ${c.enabled ? '' : 'off'} ${c.feedStatus === 'error' ? 'has-error' : ''}`}
    >
      <input
        type="checkbox"
        checked={c.enabled}
        onChange={() => onToggle(c)}
        aria-label={copy.channelEnabledAria(c.name)}
      />
      <a
        className="channel-avatar-link"
        href={openUrl}
        target="_blank"
        rel="noreferrer"
        title={copy.openOnYoutube}
      >
        {c.avatarUrl ? (
          <img
            className="channel-avatar"
            src={c.avatarUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              ;(e.target as HTMLImageElement).style.display = 'none'
              const sib = (e.target as HTMLImageElement).nextElementSibling
              if (sib) (sib as HTMLElement).style.display = 'grid'
            }}
          />
        ) : null}
        <div className="channel-avatar placeholder" style={{ display: c.avatarUrl ? 'none' : 'grid' }}>
          {avatarLetter(c.name)}
        </div>
      </a>
      <div className="channel-info">
        <a className="channel-name" href={openUrl} target="_blank" rel="noreferrer">
          {c.name}
        </a>
        <div className="channel-sub">{secondary}</div>
        <div className="channel-stats">{stats.join(' · ')}</div>
        {c.feedStatus === 'error' && c.feedError ? (
          <div className="channel-error" title={c.feedError}>
            {c.feedError}
          </div>
        ) : null}
        <TagEditor channel={c} onSetTags={onSetTags} />
      </div>
      <span className={`channel-status ${st.cls}`}>{st.text}</span>
    </div>
  )
}
