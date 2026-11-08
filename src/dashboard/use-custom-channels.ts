import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type { CustomChannel, DayWindow, SortMode, VideoRow } from '../shared/types'
import { KEEPALIVE_PORT } from '../shared/constants'
import { t } from '../shared/i18n'
import { send } from './send'
import { useDebounced } from './use-debounced'

export interface CustomProgress {
  completed: number
  total: number
  errors: number
  currentChannel?: string
}

export interface CustomNotice {
  kind: 'ok' | 'error'
  text: string
}

/**
 * State and actions for the Custom tab. Videos come from the hand-picked
 * channel list only; the subscription list and its filters are untouched.
 */
export function useCustomChannels(apiKey: string, active: boolean) {
  const [channels, setChannels] = useState<CustomChannel[]>([])
  const [videos, setVideos] = useState<VideoRow[]>([])
  const [storedCount, setStoredCount] = useState(0)
  const [loaded, setLoaded] = useState(false)

  const [days, setDays] = useState<DayWindow>(7)
  const [sort, setSort] = useState<SortMode>('views')
  const [hideShorts, setHideShorts] = useState(true)
  const [minViews, setMinViews] = useState(0)
  const [minVelocity, setMinVelocity] = useState(0)
  const [minDur, setMinDur] = useState(0)
  const [maxDur, setMaxDur] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput, 220)

  const [addInput, setAddInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<CustomProgress | null>(null)
  const [notice, setNotice] = useState<CustomNotice | null>(null)

  /** Newest query wins — older replies that arrive late are dropped. */
  const seqRef = useRef(0)
  const portRef = useRef<chrome.runtime.Port | null>(null)

  const reload = useCallback(async () => {
    const seq = ++seqRef.current
    const [listRes, queryRes] = await Promise.all([
      send<ExtensionMessage>({ type: 'custom:list' }),
      send<ExtensionMessage>({
        type: 'custom:query',
        days,
        hideShorts,
        search,
        sort,
        minViews,
        minVelocity,
        minDurationSec: minDur,
        maxDurationSec: maxDur,
      }),
    ])
    if (seq !== seqRef.current) return
    if (listRes?.type === 'custom:list:reply') setChannels(listRes.channels)
    if (queryRes?.type === 'custom:query:reply') {
      setVideos(queryRes.videos)
      setStoredCount(queryRes.storedCount)
    }
    setLoaded(true)
  }, [days, hideShorts, search, sort, minViews, minVelocity, minDur, maxDur])

  useEffect(() => {
    if (!active) return
    void reload()
  }, [active, reload])

  useEffect(() => {
    const finish = () => {
      setRunning(false)
      setProgress(null)
      portRef.current?.disconnect()
      portRef.current = null
    }
    const listener = (msg: ExtensionMessage) => {
      const ui = t()
      if (msg.type === 'custom:progress') {
        setProgress({
          completed: msg.completed,
          total: msg.total,
          errors: msg.errors,
          currentChannel: msg.currentChannel,
        })
      }
      if (msg.type === 'custom:complete') {
        finish()
        setNotice({ kind: msg.errors ? 'error' : 'ok', text: ui.customDone(msg.updated, msg.errors) })
        void reload()
      }
      if (msg.type === 'custom:error') {
        finish()
        setNotice({ kind: 'error', text: msg.message })
        void reload()
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [reload])

  const addChannel = async () => {
    const input = addInput.trim()
    if (!input || adding) return
    setAdding(true)
    setNotice(null)
    const res = (await send({ type: 'custom:add', input })) as
      | ExtensionMessage
      | { error: string }
      | undefined
    setAdding(false)
    if (!res) {
      setNotice({ kind: 'error', text: t().timeout })
      return
    }
    if ('error' in res) {
      setNotice({ kind: 'error', text: res.error })
      return
    }
    if (res.type === 'custom:add:reply') {
      setAddInput('')
      setNotice({ kind: 'ok', text: t().customAdded(res.channel.name) })
      void reload()
    }
  }

  const removeChannel = async (channelId: string) => {
    await send({ type: 'custom:remove', channelId })
    void reload()
  }

  const refreshAll = async () => {
    if (running || !channels.length) return
    const key = apiKey.trim()
    if (!key) {
      setNotice({ kind: 'error', text: t().customNeedsKey })
      return
    }
    setNotice(null)
    setRunning(true)
    setProgress({ completed: 0, total: channels.length, errors: 0 })
    // Keep the service worker alive for the whole pass.
    portRef.current = chrome.runtime.connect({ name: KEEPALIVE_PORT })
    await send({ type: 'settings:set', settings: { youtubeApiKey: key } })
    await send({ type: 'custom:fetch' })
  }

  return {
    channels,
    videos,
    storedCount,
    loaded,
    days,
    setDays,
    sort,
    setSort,
    hideShorts,
    setHideShorts,
    minViews,
    setMinViews,
    minVelocity,
    setMinVelocity,
    minDur,
    setMinDur,
    maxDur,
    setMaxDur,
    searchInput,
    setSearchInput,
    addInput,
    setAddInput,
    adding,
    addChannel,
    removeChannel,
    refreshAll,
    running,
    progress,
    notice,
  }
}
