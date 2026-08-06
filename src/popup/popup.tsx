import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ExtensionMessage } from '../shared/messages'
import type { MetaInfo } from '../shared/types'
import { formatLastUpdate } from '../shared/format'
import logoUrl from '../../public/icons/icon128.png'
import './popup.css'

function send<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>
}

function Popup() {
  const [meta, setMeta] = useState<MetaInfo | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)

  const refreshMeta = useCallback(async () => {
    const res = (await send({ type: 'meta:get' })) as ExtensionMessage
    if (res && res.type === 'meta:get:reply') setMeta(res.meta)
  }, [])

  useEffect(() => {
    void refreshMeta()
    const listener = (msg: ExtensionMessage) => {
      if (msg.type === 'channels:progress') {
        setScanning(true)
        setStatus(msg.progress.status)
        setError('')
      }
      if (msg.type === 'channels:complete') {
        setScanning(false)
        setStatus(`${msg.count} kanal tarandı`)
        void refreshMeta()
      }
      if (msg.type === 'channels:error') {
        setScanning(false)
        setError(msg.message)
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [refreshMeta])

  const openDashboard = async () => {
    await send({ type: 'dashboard:open' })
    window.close()
  }

  const scan = async () => {
    setError('')
    setStatus('Tarama başlıyor…')
    setScanning(true)
    await send({ type: 'channels:scan' })
  }

  return (
    <div className="popup">
      <div className="brand">
        <img className="brand-logo" src={logoUrl} alt="" width={40} height={40} />
        <div>
          <h1>Hot Subs</h1>
          <p>Seçili abonelik trendleri</p>
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <span>Aktif kanal</span>
          <strong>
            {meta?.enabledCount ?? '—'}
            <span style={{ color: 'var(--color-ink-muted)', fontSize: 12 }}>
              {' '}
              / {meta?.channelCount ?? '—'}
            </span>
          </strong>
        </div>
        <div className="stat">
          <span>Videolar</span>
          <strong>{meta?.videoCount ?? '—'}</strong>
        </div>
        <div className="stat">
          <span>Hata</span>
          <strong>{meta?.errorCount ?? 0}</strong>
        </div>
        <div className="stat">
          <span>Son senkron</span>
          <strong style={{ fontSize: 12 }}>
            {formatLastUpdate(meta?.lastFullFeedSyncAt ?? meta?.lastPartialFeedSyncAt)}
          </strong>
        </div>
      </div>

      <button className="btn btn-primary" type="button" onClick={() => void openDashboard()}>
        Dashboard’u aç
      </button>

      <div className="row">
        <button
          className="btn btn-secondary"
          type="button"
          disabled={scanning}
          onClick={() => void scan()}
        >
          {scanning ? 'Taranıyor…' : 'Abonelikleri tara'}
        </button>
      </div>

      <div className={`status ${error ? 'error' : status ? 'ok' : ''}`}>
        {error || status}
      </div>

      <p className="hint">
        Kanallar sekmesinden istemediklerini kapat. API key yok; veri tarayıcında kalır.
      </p>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
)
