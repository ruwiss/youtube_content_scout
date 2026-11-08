import type { ReactNode } from 'react'
import type { DayWindow, SortMode, VideoView } from '../shared/types'
import {
  DAY_OPTIONS,
  MIN_VIEWS_PRESETS,
  MIN_DURATION_PRESETS,
  MAX_DURATION_PRESETS,
} from '../shared/constants'
import { minViewsLabel, minVelocityLabel } from '../shared/format'
import { t } from '../shared/i18n'
import { MIN_VELOCITY_PRESETS, VIDEO_VIEWS } from './presets'

/** A labelled control group in the filter band. */
export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="filter-group">
      <span className="filter-label">{label}</span>
      <div className="filter-controls">{children}</div>
    </div>
  )
}

export interface SegOption<T> {
  id: T
  label: string
  title?: string
}

/** Single-choice segmented control with aria-pressed buttons. */
export function Seg<T extends string | number>({
  value,
  options,
  onPick,
  aria,
}: {
  value: T
  options: Array<SegOption<T>>
  onPick: (v: T) => void
  aria: string
}) {
  return (
    <div className="seg" role="group" aria-label={aria}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`seg-btn ${value === o.id ? 'is-active' : ''}`}
          aria-pressed={value === o.id}
          title={o.title}
          onClick={() => onPick(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function DayButtons({
  value,
  onPick,
}: {
  value: DayWindow
  onPick: (d: DayWindow) => void
}) {
  const copy = t()
  return (
    <Seg
      value={value}
      onPick={onPick}
      aria={copy.dayFilterAria}
      options={DAY_OPTIONS.map((d) => ({ id: d, label: d === 0 ? copy.all : copy.dayShort(d) }))}
    />
  )
}

/** Every sort mode with its label and explanation, in display order. */
export function sortOptions(): Array<SegOption<SortMode>> {
  const copy = t()
  return [
    { id: 'velocity', label: copy.sortVelocity, title: copy.sortVelocityTitle },
    { id: 'views', label: copy.sortViews, title: copy.sortViewsTitle },
    { id: 'newest', label: copy.sortNewest, title: copy.sortNewestTitle },
    { id: 'outlier', label: copy.sortOutlier, title: copy.sortOutlierTitle },
    { id: 'subRatio', label: copy.sortSubRatio, title: copy.sortSubRatioTitle },
    { id: 'momentum', label: copy.sortMomentum, title: copy.sortMomentumTitle },
  ]
}

/** Compact labelled native select — one control instead of a long button row. */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string
  value: T
  options: Array<SegOption<T>>
  onPick: (v: T) => void
}) {
  const current = options.find((o) => o.id === value)
  return (
    <label className="select-field" title={current?.title}>
      <span className="select-label">{label}</span>
      <select
        className="select"
        value={value}
        onChange={(e) => onPick(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SortSelect({ value, onPick }: { value: SortMode; onPick: (s: SortMode) => void }) {
  return <SelectField label={t().labelSort} value={value} options={sortOptions()} onPick={onPick} />
}

export function MinViewsGroup({ value, onPick }: { value: number; onPick: (n: number) => void }) {
  const copy = t()
  return (
    <FilterGroup label={copy.labelMinViews}>
      <Seg
        value={value}
        onPick={onPick}
        aria={copy.minViewsAria}
        options={MIN_VIEWS_PRESETS.map((n) => ({ id: n as number, label: minViewsLabel(n) }))}
      />
    </FilterGroup>
  )
}

export function VelocityGroup({ value, onPick }: { value: number; onPick: (n: number) => void }) {
  const copy = t()
  return (
    <FilterGroup label={copy.labelVelocity}>
      <Seg
        value={value}
        onPick={onPick}
        aria={copy.minVelocityAria}
        options={MIN_VELOCITY_PRESETS.map((n) => ({ id: n as number, label: minVelocityLabel(n) }))}
      />
    </FilterGroup>
  )
}

export function DurationGroup({
  minDur,
  maxDur,
  onMin,
  onMax,
}: {
  minDur: number
  maxDur: number
  onMin: (s: number) => void
  onMax: (s: number) => void
}) {
  const copy = t()
  return (
    <FilterGroup label={copy.labelDuration}>
      <Seg
        value={minDur}
        onPick={onMin}
        aria={copy.durMinAria}
        options={MIN_DURATION_PRESETS.map((s) => ({
          id: s as number,
          label: s === 0 ? copy.all : copy.durMinLabel(s / 60),
        }))}
      />
      <Seg
        value={maxDur}
        onPick={onMax}
        aria={copy.durMaxAria}
        options={MAX_DURATION_PRESETS.map((s) => ({
          id: s as number,
          label: s === 0 ? copy.all : copy.durMaxLabel(s / 3600),
        }))}
      />
    </FilterGroup>
  )
}

/** Feed / Saved / Hidden as underlined text tabs. */
export function ViewTabs({ value, onPick }: { value: VideoView; onPick: (v: VideoView) => void }) {
  const copy = t()
  const labels: Record<VideoView, string> = {
    feed: copy.viewFeed,
    saved: copy.viewSaved,
    hidden: copy.viewHidden,
  }
  return (
    <div className="view-tabs" role="group" aria-label={copy.viewAria}>
      {VIDEO_VIEWS.map((v) => (
        <button
          key={v}
          type="button"
          className={`view-tab ${value === v ? 'is-active' : ''}`}
          aria-pressed={value === v}
          onClick={() => onPick(v)}
        >
          {labels[v]}
        </button>
      ))}
    </div>
  )
}

/** Tag filter chips: "All" plus every tag on any channel. */
export function TagGroup({
  tags,
  value,
  onPick,
}: {
  tags: string[]
  value: string
  onPick: (tag: string) => void
}) {
  const copy = t()
  if (!tags.length) return null
  return (
    <FilterGroup label={copy.labelTag}>
      <Seg
        value={value}
        onPick={onPick}
        aria={copy.tagFilterAria}
        options={[{ id: '', label: copy.all }, ...tags.map((tag) => ({ id: tag, label: tag }))]}
      />
    </FilterGroup>
  )
}
