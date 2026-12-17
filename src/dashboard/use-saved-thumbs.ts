import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type { SavedThumb } from '../shared/types'
import { needsStats } from '../shared/saved-thumbs'
import { t } from '../shared/i18n'
import { send } from './send'

export interface ThumbNotice {
  kind: 'ok' | 'error'
  text: string
}

type Reply = ExtensionMessage | { error: string } | undefined

/** Saved covers: list, save, delete, and the cheap view-count refresh. */
export function useSavedThumbs(apiKey: string, active: boolean) {
  const [thumbs, setThumbs] = useState<SavedThumb[]>([])
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set())
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<ThumbNotice | null>(null)
  const autoRan = useRef(false)

  const reload = useCallback(async () => {
    const res = await send<Reply>({ type: 'thumbs:list' })
    if (res && 'type' in res && res.type === 'thumbs:list:reply') setThumbs(res.thumbs)
    setLoaded(true)
  }, [])

  useEffect(() => {
    void reload()
    const listener = (msg: ExtensionMessage) => {
      if (msg.type === 'thumbs:changed') void reload()
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [reload])

  const refresh = useCallback(
    async (staleOnly: boolean) => {
      setRefreshing(true)
      setNotice(null)
      const res = await send<Reply>({ type: 'thumbs:refresh', staleOnly })
      setRefreshing(false)
      if (!res) setNotice({ kind: 'error', text: t().timeout })
      else if ('error' in res && res.error) setNotice({ kind: 'error', text: res.error })
      await reload()
    },
    [reload],
  )

  // Once per visit: bring day-old figures up to date. One unit covers 50 covers.
  useEffect(() => {
    if (!active || !loaded || autoRan.current || !apiKey.trim()) return
    autoRan.current = true
    if (thumbs.some((x) => needsStats(x) || (!x.baselineAt && !x.gone))) void refresh(true)
  }, [active, loaded, apiKey, thumbs, refresh])

  const save = async (input: string): Promise<boolean> => {
    if (saving.has(input)) return false
    setSaving((prev) => new Set(prev).add(input))
    setNotice(null)
    const res = await send<Reply>({ type: 'thumbs:save', input })
    setSaving((prev) => {
      const next = new Set(prev)
      next.delete(input)
      return next
    })
    if (!res || !('type' in res) || res.type !== 'thumbs:save:reply') {
      setNotice({ kind: 'error', text: res && 'error' in res && res.error ? res.error : t().timeout })
      return false
    }
    setNotice({ kind: 'ok', text: res.existed ? t().thumbAlreadySaved : t().thumbSaved })
    await reload()
    return true
  }

  const remove = async (videoId: string) => {
    setNotice(null)
    await send({ type: 'thumbs:remove', videoId })
    await reload()
  }

  const savedIds = useMemo(() => new Set(thumbs.map((x) => x.videoId)), [thumbs])

  return { thumbs, savedIds, loaded, saving, refreshing, notice, setNotice, refresh, save, remove }
}

export type SavedThumbs = ReturnType<typeof useSavedThumbs>
