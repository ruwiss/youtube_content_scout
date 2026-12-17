import { useEffect, useMemo, useState } from 'react'
import type { SavedThumb, ThumbSort } from '../shared/types'
import { readThumbImage } from '../db/thumb-images'
import { foldText } from '../shared/filter-sort'
import { formatCompact, formatRelativeTime, formatViews } from '../shared/format'
import { localeTag, t } from '../shared/i18n'
import {
  isEarlyScore,
  sortThumbs,
  subscriberRatio,
  thumbScore,
  videoUrl,
  viewsGained,
} from '../shared/saved-thumbs'
import { ConfirmDialog } from './ConfirmDialog'
import { SelectField } from './FilterControls'
import { PagedCatalogue } from './PagedCatalogue'
import { ActionButton, iconStroke } from './VideoCard'
import type { SavedThumbs } from './use-saved-thumbs'

function formatScore(score: number): string {
  const digits = score >= 10 ? 0 : 1
  return new Intl.NumberFormat(localeTag(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(score)
}

function downloadImage(v: SavedThumb, dataUrl: string): void {
  const ext = /^data:image\/(\w+)/.exec(dataUrl)?.[1]?.replace('jpeg', 'jpg') ?? 'jpg'
  const name = v.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = `${name || 'thumbnail'} [${v.videoId}].${ext}`
  a.click()
}

function ThumbCard({
  thumb: v,
  onCopyUrl,
  onRemove,
}: {
  thumb: SavedThumb
  onCopyUrl: () => void
  onRemove: () => void
}) {
  const copy = t()
  const [image, setImage] = useState<string>()
  useEffect(() => {
    let cancelled = false
    void readThumbImage(v.videoId).then((data) => {
      if (!cancelled) setImage(data)
    })
    return () => {
      cancelled = true
    }
  }, [v.videoId])

  const score = thumbScore(v)
  const gained = viewsGained(v)
  const ratio = subscriberRatio(v)
  const details = [
    v.publishedAt ? formatRelativeTime(v.publishedAt) : '',
    ratio != null ? copy.metricSubRatio(ratio * 100) : '',
    gained ? copy.thumbGained(formatCompact(gained)) : '',
  ].filter(Boolean)
  const dates = [
    copy.thumbSavedAgo(formatRelativeTime(v.savedAt)),
    v.statsAt ? copy.thumbStatsAgo(formatRelativeTime(v.statsAt)) : '',
  ].filter(Boolean)

  return (
    <a className="item thumb-item" href={videoUrl(v)} target="_blank" rel="noreferrer">
      <div className="item-media">
        {image ? <img className="thumb-img" src={image} alt="" decoding="async" /> : null}
        <div className="item-actions">
          <ActionButton label={copy.thumbCopyUrl} onClick={onCopyUrl}>
            <path
              {...iconStroke}
              d="M6.5 9.5l3-3M7.5 4.5L9 3a2.8 2.8 0 0 1 4 4l-1.5 1.5M8.500 11.500L7 13a2.800 2.800 0 0 1-4-4l1.500-1.500"
            />
          </ActionButton>
          {image ? (
            <ActionButton label={copy.thumbDownload} onClick={() => downloadImage(v, image)}>
              <path {...iconStroke} d="M8 2.500V10M4.500 7L8 10.500 11.500 7M3 13.500h10" />
            </ActionButton>
          ) : null}
          <ActionButton label={copy.thumbRemove} onClick={onRemove}>
            <path {...iconStroke} d="M3 4.500h10M6.500 4.500v-2h3v2M4.500 4.500l.5 9h6l.5-9" />
          </ActionButton>
        </div>
      </div>
      <div className="item-body">
        <div className="thumb-figures">
          {score != null ? (
            <span
              className={`thumb-score ${score >= 1 ? 'is-above' : ''}`}
              title={copy.thumbScoreTitle(formatScore(score), formatCompact(v.baselineViews ?? 0))}
            >
              {formatScore(score)}×
            </span>
          ) : (
            <span className="thumb-score is-none" title={copy.thumbNoScoreTitle}>
              {copy.thumbNoScore}
            </span>
          )}
          {v.views != null ? <span>{formatViews(v.views)}</span> : null}
          {score != null && isEarlyScore(v) ? (
            <span className="thumb-early" title={copy.thumbEarlyTitle}>
              {copy.thumbEarly}
            </span>
          ) : null}
        </div>
        <h3 className="item-title">{v.title}</h3>
        <div className="item-channel">{v.channelName}</div>
        {details.length ? <div className="item-price">{details.join(' · ')}</div> : null}
        <div className="item-price">{dates.join(' · ')}</div>
        {v.gone ? <div className="thumb-gone">{copy.thumbGone}</div> : null}
      </div>
    </a>
  )
}

export function ThumbsTab({
  saved,
  hasKey,
  onOpenSettings,
}: {
  saved: SavedThumbs
  hasKey: boolean
  onOpenSettings: () => void
}) {
  const copy = t()
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<ThumbSort>('score')
  const [removing, setRemoving] = useState<SavedThumb | null>(null)
  const adding = saved.saving.has(input.trim())

  const rows = useMemo(() => {
    const q = foldText(search.trim())
    const list = q
      ? saved.thumbs.filter((v) => foldText(`${v.title} ${v.channelName}`).includes(q))
      : saved.thumbs
    return sortThumbs(list, sort)
  }, [saved.thumbs, search, sort])

  return (
    <div className="custom-sheet">
      <form
        className="custom-add"
        onSubmit={(e) => {
          e.preventDefault()
          void saved.save(input.trim()).then((ok) => {
            if (ok) setInput('')
          })
        }}
      >
        <input
          className="search custom-input"
          aria-label={copy.thumbInputPlaceholder}
          placeholder={copy.thumbInputPlaceholder}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
        <button
          className="btn btn-primary"
          type="submit"
          disabled={adding || !input.trim()}
          data-state={adding ? 'loading' : undefined}
        >
          {copy.thumbAddButton}
        </button>
      </form>
      <p className="hint">{copy.thumbHint}</p>
      {!hasKey ? (
        <p className="hint">
          {copy.thumbNeedsKey}{' '}
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            {copy.settingsSetKey}
          </button>
        </p>
      ) : null}
      {saved.notice ? (
        <div className={`notice ${saved.notice.kind}`} role="status">
          {saved.notice.text}
        </div>
      ) : null}

      {saved.thumbs.length ? (
        <section className="toolbar" aria-label={copy.tabThumbs}>
          <div className="toolbar-row">
            <SelectField
              label={copy.labelSort}
              value={sort}
              onPick={setSort}
              options={[
                { id: 'score', label: copy.thumbSortScore, title: copy.thumbSortScoreTitle },
                { id: 'views', label: copy.sortViews, title: copy.sortViewsTitle },
                { id: 'subRatio', label: copy.sortSubRatio, title: copy.sortSubRatioTitle },
                { id: 'saved', label: copy.thumbSortSaved },
              ]}
            />
            <div className="toolbar-end">
              <input
                className="search toolbar-search"
                type="search"
                placeholder={copy.thumbSearch}
                aria-label={copy.thumbSearch}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </section>
      ) : null}

      {!saved.loaded ? null : !saved.thumbs.length ? (
        <div className="empty">
          <h2>{copy.thumbEmptyTitle}</h2>
          <p>{copy.thumbEmptyBody}</p>
        </div>
      ) : !rows.length ? (
        <div className="empty">
          <h2>{copy.emptyNoResultsTitle}</h2>
        </div>
      ) : (
        <PagedCatalogue
          items={rows}
          resetKey={`${sort}|${search.trim()}`}
          getKey={(v) => v.videoId}
          render={(v) => (
            <ThumbCard
              thumb={v}
              onRemove={() => setRemoving(v)}
              onCopyUrl={() => {
                void navigator.clipboard
                  .writeText(videoUrl(v))
                  .then(() => saved.setNotice({ kind: 'ok', text: t().thumbUrlCopied }))
              }}
            />
          )}
        />
      )}

      {removing ? (
        <ConfirmDialog
          title={copy.thumbRemoveTitle}
          confirmLabel={copy.thumbRemove}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            void saved.remove(removing.videoId)
            setRemoving(null)
          }}
        >
          <strong>{removing.title}</strong>
          {copy.thumbRemoveBody}
        </ConfirmDialog>
      ) : null}
    </div>
  )
}
