import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { DayWindow, SortMode, VideoRow, VideoView } from '../shared/types'
import { minViewsLabel, minVelocityLabel } from '../shared/format'
import { t } from '../shared/i18n'
import {
  DayButtons,
  DurationGroup,
  MinViewsGroup,
  SortSelect,
  TagGroup,
  VelocityGroup,
  ViewTabs,
} from './FilterControls'
import { exportVideos } from './export'

interface Props {
  /** Omit for lists without Saved/Hidden views (Custom tab). */
  view?: VideoView
  onView?: (v: VideoView) => void
  days: DayWindow
  onDays: (d: DayWindow) => void
  sort: SortMode
  onSort: (s: SortMode) => void
  search: string
  onSearch: (q: string) => void
  minViews: number
  onMinViews: (n: number) => void
  minVelocity: number
  onMinVelocity: (n: number) => void
  minDur: number
  onMinDur: (s: number) => void
  maxDur: number
  onMaxDur: (s: number) => void
  hideShorts: boolean
  onHideShorts: (v: boolean) => void
  /** Omit to hide the "Hide watched" toggle. */
  hideWatched?: boolean
  onHideWatched?: (v: boolean) => void
  tags?: string[]
  tag?: string
  onTag?: (tag: string) => void
  /** Rows the export menu writes out (the full filtered list). */
  exportRows: VideoRow[]
}

interface ActiveChip {
  key: string
  label: string
  clear: () => void
}

/**
 * Videos toolbar: one row of everyday controls (view, period, sort, search),
 * with the rarer filters folded into a panel. Active panel filters stay
 * visible as removable chips so nothing is hidden silently.
 */
export function VideoToolbar(p: Props) {
  const copy = t()
  const panelId = useId()
  const [open, setOpen] = useState(false)

  const chips: ActiveChip[] = []
  if (p.minViews > 0) {
    chips.push({ key: 'views', label: copy.chipMinViews(minViewsLabel(p.minViews)), clear: () => p.onMinViews(0) })
  }
  if (p.minVelocity > 0) {
    chips.push({ key: 'velocity', label: minVelocityLabel(p.minVelocity), clear: () => p.onMinVelocity(0) })
  }
  if (p.minDur > 0) {
    chips.push({ key: 'minDur', label: copy.durMinLabel(p.minDur / 60), clear: () => p.onMinDur(0) })
  }
  if (p.maxDur > 0) {
    chips.push({ key: 'maxDur', label: copy.durMaxLabel(p.maxDur / 3600), clear: () => p.onMaxDur(0) })
  }
  if (p.hideShorts) {
    chips.push({ key: 'shorts', label: copy.chipNoShorts, clear: () => p.onHideShorts(false) })
  }
  if (p.hideWatched && p.onHideWatched) {
    const off = p.onHideWatched
    chips.push({ key: 'watched', label: copy.hideWatched, clear: () => off(false) })
  }
  if (p.tag && p.onTag) {
    const off = p.onTag
    chips.push({ key: 'tag', label: copy.chipTag(p.tag), clear: () => off('') })
  }

  const clearAll = () => {
    for (const c of chips) c.clear()
  }

  return (
    <section className="toolbar" aria-label={copy.filtersButton}>
      <div className="toolbar-row">
        {p.view && p.onView ? <ViewTabs value={p.view} onPick={p.onView} /> : null}
        <DayButtons value={p.days} onPick={p.onDays} />
        <SortSelect value={p.sort} onPick={p.onSort} />
        <div className="toolbar-end">
          <input
            className="search toolbar-search"
            type="search"
            placeholder={copy.searchVideos}
            aria-label={copy.searchVideos}
            value={p.search}
            onChange={(e) => p.onSearch(e.target.value)}
          />
          <button
            type="button"
            className={`btn btn-secondary filter-toggle ${open ? 'is-open' : ''}`}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
          >
            {copy.filtersButton}
            {chips.length ? <span className="filter-count">{chips.length}</span> : null}
            <Caret />
          </button>
          <ExportMenu rows={p.exportRows} />
        </div>
      </div>

      {open ? (
        <div className="filter-panel" id={panelId}>
          <MinViewsGroup value={p.minViews} onPick={p.onMinViews} />
          <VelocityGroup value={p.minVelocity} onPick={p.onMinVelocity} />
          <DurationGroup minDur={p.minDur} maxDur={p.maxDur} onMin={p.onMinDur} onMax={p.onMaxDur} />
          {p.tags && p.onTag ? <TagGroup tags={p.tags} value={p.tag ?? ''} onPick={p.onTag} /> : null}
          <div className="filter-panel-toggles">
            <label className="toggle">
              <input
                type="checkbox"
                checked={!p.hideShorts}
                onChange={(e) => p.onHideShorts(!e.target.checked)}
              />
              {copy.shorts}
            </label>
            {p.onHideWatched ? (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={Boolean(p.hideWatched)}
                  onChange={(e) => p.onHideWatched?.(e.target.checked)}
                />
                {copy.hideWatched}
              </label>
            ) : null}
            {chips.length ? (
              <button type="button" className="link-btn" onClick={clearAll}>
                {copy.filtersReset}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {chips.length && !open ? (
        <div className="chip-row">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              className="fchip"
              aria-label={copy.chipRemoveAria(c.label)}
              onClick={c.clear}
            >
              {c.label}
              <span aria-hidden>×</span>
            </button>
          ))}
          {chips.length > 1 ? (
            <button type="button" className="link-btn chip-clear" onClick={clearAll}>
              {copy.filtersReset}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/** Flat chevron; rotates when its button is expanded. */
export function Caret() {
  return (
    <svg className="caret" width="10" height="6" viewBox="0 0 10 6" aria-hidden focusable="false">
      <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

/** Small disclosure menu; closes on outside click, Escape, or after a pick. */
export function Menu({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className="btn btn-ghost"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <Caret />
      </button>
      {open ? (
        <div className="menu-pop" id={menuId}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  )
}

function ExportMenu({ rows }: { rows: VideoRow[] }) {
  const copy = t()
  return (
    <Menu label={copy.exportMenu}>
      {(close) => (
        <>
          <button
            type="button"
            className="menu-item"
            disabled={!rows.length}
            onClick={() => {
              exportVideos(rows, 'csv')
              close()
            }}
          >
            {copy.exportCsv}
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={!rows.length}
            onClick={() => {
              exportVideos(rows, 'json')
              close()
            }}
          >
            {copy.exportJson}
          </button>
        </>
      )}
    </Menu>
  )
}
