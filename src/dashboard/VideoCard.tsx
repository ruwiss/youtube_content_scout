import type { MouseEvent, ReactNode } from 'react'
import type { SortMode, VideoFlags, VideoRow, VideoView } from '../shared/types'
import { formatDuration, formatRelativeTime, formatViews } from '../shared/format'
import { formatVelocity, videoVelocity } from '../shared/filter-sort'
import { dedupeChannelName } from '../shared/channel-display'
import { t } from '../shared/i18n'
import { VideoThumb } from './VideoThumb'

/** Outlier badge shows on the thumbnail from this score upward, whatever the sort. */
const OUTLIER_BADGE_MIN = 3

interface Props {
  video: VideoRow
  /** Active sort — decides which metric is printed under the title */
  sort: SortMode
  /** When set, a channel-disable control is shown on the thumbnail */
  onExclude?: (e: MouseEvent) => void
  excludeAria?: string
  /** When set, hide / save / watched actions are shown on hover and focus */
  onFlags?: (flags: Partial<VideoFlags>) => void
  view?: VideoView
  /** When set, a save-cover action is shown on hover and focus */
  onSaveThumb?: () => void
  thumbSaved?: boolean
  thumbSaving?: boolean
}

export function ActionButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={`item-action ${pressed ? 'is-on' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      aria-disabled={disabled}
      onClick={(e) => {
        // The card is a link — never let an action open the video.
        e.preventDefault()
        e.stopPropagation()
        if (!disabled) onClick()
      }}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        {children}
      </svg>
    </button>
  )
}

export const iconStroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

function metricText(v: VideoRow, sort: SortMode): ReactNode {
  const copy = t()
  switch (sort) {
    case 'velocity':
      return <span className="heat" title={copy.viewsPerHour}>{formatVelocity(videoVelocity(v))}</span>
    case 'outlier':
      return v.outlierScore != null ? <span className="heat">{copy.metricOutlier(v.outlierScore)}</span> : null
    case 'subRatio':
      return v.subRatio != null ? <span className="heat">{copy.metricSubRatio(v.subRatio * 100)}</span> : null
    case 'momentum':
      return v.momentum != null ? (
        <span className="heat" title={copy.viewsPerHour}>
          {copy.metricMomentum(formatVelocity(v.momentum))}
        </span>
      ) : null
    default:
      return null
  }
}

export function VideoCard({
  video: v,
  sort,
  onExclude,
  excludeAria,
  onFlags,
  view = 'feed',
  onSaveThumb,
  thumbSaved,
  thumbSaving,
}: Props) {
  const copy = t()
  const channel = dedupeChannelName(v.channelName)
  const duration = v.durationSeconds != null && v.durationSeconds > 0 ? formatDuration(v.durationSeconds) : ''
  const flags = v.flags ?? {}
  const metric = metricText(v, sort)
  const showOutlierBadge = (v.outlierScore ?? 0) >= OUTLIER_BADGE_MIN

  return (
    <a
      className={`item ${flags.watched ? 'is-watched' : ''}`}
      href={`https://www.youtube.com/watch?v=${v.videoId}`}
      target="_blank"
      rel="noreferrer"
    >
      <div className="item-media">
        <VideoThumb videoId={v.videoId} src={v.thumbnailUrl} />
        {v.isShort || v.isNew || showOutlierBadge ? (
          <div className="item-marks">
            {v.isShort ? <span className="mark short">{copy.shorts}</span> : null}
            {v.isNew ? <span className="mark new">{copy.badgeNew}</span> : null}
            {showOutlierBadge ? (
              <span className="mark outlier" title={copy.outlierBadgeTitle(v.outlierScore ?? 0)}>
                {(v.outlierScore ?? 0).toFixed(1)}×
              </span>
            ) : null}
          </div>
        ) : null}
        {duration ? (
          <span className="mark duration" title={copy.duration}>
            {duration}
          </span>
        ) : null}
        {onExclude ? (
          <button
            type="button"
            className="item-drop"
            title={copy.excludeChannelTitle}
            aria-label={excludeAria ?? copy.excludeChannelTitle}
            onClick={onExclude}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path {...iconStroke} strokeWidth={2} d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        ) : null}
        {onFlags || onSaveThumb ? (
          <div className="item-actions">
            {onFlags ? (
              <>
                {view === 'hidden' ? (
                  <ActionButton label={copy.actionUnhide} onClick={() => onFlags({ hidden: false })}>
                    <path {...iconStroke} d="M1.5 8s2.3-4.5 6.5-4.5S14.5 8 14.5 8 12.200 12.500 8 12.500 1.5 8 1.5 8Z" />
                    <circle {...iconStroke} cx="8" cy="8" r="2" />
                  </ActionButton>
                ) : (
                  <ActionButton label={copy.actionHide} onClick={() => onFlags({ hidden: true })}>
                    <path {...iconStroke} d="M2 2l12 12M6.200 4.100A6.500 6.500 0 0 1 8 3.500c4.200 0 6.500 4.500 6.500 4.500a10 10 0 0 1-2 2.500M4 5.600A10 10 0 0 0 1.500 8S3.800 12.500 8 12.500c.9 0 1.700-.2 2.400-.5" />
                  </ActionButton>
                )}
                <ActionButton
                  label={flags.saved ? copy.actionUnsave : copy.actionSave}
                  pressed={Boolean(flags.saved)}
                  onClick={() => onFlags({ saved: !flags.saved })}
                >
                  <path
                    {...iconStroke}
                    fill={flags.saved ? 'currentColor' : 'none'}
                    d="M4 2.500h8v11l-4-3-4 3v-11Z"
                  />
                </ActionButton>
                <ActionButton
                  label={flags.watched ? copy.actionUnwatched : copy.actionWatched}
                  pressed={Boolean(flags.watched)}
                  onClick={() => onFlags({ watched: !flags.watched })}
                >
                  <path {...iconStroke} d="M2.500 8.500l3.500 3.500 7.500-8" />
                </ActionButton>
              </>
            ) : null}
            {onSaveThumb ? (
              <ActionButton
                label={thumbSaved ? copy.thumbAlreadySaved : copy.thumbSave}
                pressed={Boolean(thumbSaved)}
                disabled={thumbSaved || thumbSaving}
                onClick={onSaveThumb}
              >
                <path {...iconStroke} d="M2 3.500h12v9H2zM2.500 11L6 7.500 8.500 10 10 8.500l3.500 3" />
              </ActionButton>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="item-body">
        <h3 className="item-title">{v.title}</h3>
        <div className="item-channel">{channel}</div>
        <div className="item-price">
          {formatViews(v.viewCount)}
          {metric ? (
            <>
              {' · '}
              {metric}
            </>
          ) : null}
          {v.publishedAt > 0 ? (
            <>
              {' · '}
              {formatRelativeTime(v.publishedAt)}
            </>
          ) : null}
        </div>
      </div>
    </a>
  )
}
