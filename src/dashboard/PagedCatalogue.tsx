import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../shared/i18n'
import { PAGE_SIZE } from './presets'

interface Props<T> {
  items: T[]
  /** Changing this string rewinds to the first page (filters, view, sort…) */
  resetKey: string
  getKey: (item: T) => string
  render: (item: T) => ReactNode
}

/**
 * Catalogue grid that mounts items one page at a time. An IntersectionObserver
 * sentinel loads the next page near the viewport; a button is the fallback.
 */
export function PagedCatalogue<T>({ items, resetKey, getKey, render }: Props<T>) {
  const copy = t()
  const [limit, setLimit] = useState(PAGE_SIZE)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const total = items.length
  const hasMore = limit < total

  useEffect(() => {
    setLimit(PAGE_SIZE)
  }, [resetKey])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE_SIZE)
      },
      { rootMargin: '800px 0px' },
    )
    observer.observe(node)
    // Re-created after every page, so a sentinel that is still in view fires again.
    return () => observer.disconnect()
  }, [hasMore, limit])

  return (
    <>
      <div className="catalogue">
        {items.slice(0, limit).map((item) => (
          <Fragment key={getKey(item)}>{render(item)}</Fragment>
        ))}
      </div>
      {hasMore ? (
        <div ref={sentinelRef} className="catalogue-more">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setLimit((n) => n + PAGE_SIZE)}
          >
            {copy.showMore(total - limit)}
          </button>
        </div>
      ) : null}
    </>
  )
}
