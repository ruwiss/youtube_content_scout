import { useEffect, useMemo, useState } from 'react'
import { thumbnailCandidates } from '../shared/thumbnails'

interface Props {
  videoId: string
  src?: string
  alt?: string
}

/**
 * Thumbnail with automatic fallback chain when CDN URL fails.
 */
export function VideoThumb({ videoId, src, alt = '' }: Props) {
  const candidates = useMemo(
    () => thumbnailCandidates(videoId, src),
    [videoId, src],
  )
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setIndex(0)
    setFailed(false)
  }, [videoId, src])

  if (failed || !candidates.length) {
    return (
      <div className="thumb-fallback" aria-hidden>
        <span>▶</span>
      </div>
    )
  }

  return (
    <img
      className="thumb-img"
      src={candidates[Math.min(index, candidates.length - 1)]}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        setIndex((i) => {
          if (i + 1 < candidates.length) return i + 1
          setFailed(true)
          return i
        })
      }}
    />
  )
}
