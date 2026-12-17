import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type { ChannelFolder, CustomChannel, DayWindow, SortMode, VideoRow } from '../shared/types'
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

type Reply = ExtensionMessage | { error: string } | undefined

const FOLDER_KEY = 'contentscout.customFolder'

/**
 * State and actions for the Custom tab. Videos come from the open folder's
 * channels only; the subscription list and its filters are untouched.
 */
export function useCustomChannels(apiKey: string, active: boolean) {
  const [allChannels, setAllChannels] = useState<CustomChannel[]>([])
  const [folders, setFolders] = useState<ChannelFolder[]>([])
  const [folderId, setFolderId] = useState(() => localStorage.getItem(FOLDER_KEY) ?? '')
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
    const listRes = await send<ExtensionMessage>({ type: 'custom:list' })
    if (seq !== seqRef.current || listRes?.type !== 'custom:list:reply') return
    setAllChannels(listRes.channels)
    setFolders(listRes.folders)
    if (!listRes.folders.some((f) => f.id === folderId)) {
      // First run, or the remembered folder is gone. Changing it reloads.
      setFolderId(listRes.folders[0].id)
      return
    }
    const queryRes = await send<ExtensionMessage>({
      type: 'custom:query',
      folderId,
      days,
      hideShorts,
      search,
      sort,
      minViews,
      minVelocity,
      minDurationSec: minDur,
      maxDurationSec: maxDur,
    })
    if (seq !== seqRef.current) return
    if (queryRes?.type === 'custom:query:reply') {
      setVideos(queryRes.videos)
      setStoredCount(queryRes.storedCount)
    }
    setLoaded(true)
  }, [folderId, days, hideShorts, search, sort, minViews, minVelocity, minDur, maxDur])

  const channels = useMemo(
    () => allChannels.filter((c) => c.folderIds?.includes(folderId)),
    [allChannels, folderId],
  )
  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const c of allChannels) {
      for (const id of c.folderIds ?? []) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    return counts
  }, [allChannels])

  const pickFolder = (id: string) => {
    if (id === folderId) return
    localStorage.setItem(FOLDER_KEY, id)
    setNotice(null)
    // Never show one folder's videos under another's name while the query runs.
    setVideos([])
    setLoaded(false)
    setFolderId(id)
  }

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
    const res = await send<Reply>({ type: 'custom:add', input, folderId })
    setAdding(false)
    if (!res) {
      setNotice({ kind: 'error', text: t().timeout })
      return
    }
    if (!('type' in res)) {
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
    await send({ type: 'custom:remove', channelId, folderId })
    void reload()
  }

  const moveChannel = async (channel: CustomChannel, toId: string) => {
    await send({ type: 'custom:move', channelId: channel.channelId, fromId: folderId, toId })
    const folder = folders.find((f) => f.id === toId)
    if (folder) setNotice({ kind: 'ok', text: t().folderMoved(channel.name, folder.name) })
    void reload()
  }

  /** Run a folder change and open the folder it answers with. */
  const changeFolder = async (msg: ExtensionMessage): Promise<boolean> => {
    setNotice(null)
    const res = await send<Reply>(msg)
    if (!res || !('type' in res) || res.type !== 'custom:folder:reply') {
      setNotice({ kind: 'error', text: res && 'error' in res && res.error ? res.error : t().timeout })
      return false
    }
    if (res.folderId === folderId) void reload()
    else pickFolder(res.folderId)
    return true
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
    await send({ type: 'custom:fetch', folderId })
  }

  return {
    channels,
    totalChannels: allChannels.length,
    folders,
    folderId,
    folderCounts,
    pickFolder,
    addFolder: (name: string) => changeFolder({ type: 'custom:folder:add', name }),
    renameFolder: (name: string) => changeFolder({ type: 'custom:folder:rename', folderId, name }),
    removeFolder: () => void changeFolder({ type: 'custom:folder:remove', folderId }),
    moveChannel,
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
