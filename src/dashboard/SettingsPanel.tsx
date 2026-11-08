import { useEffect, useRef, useState } from 'react'
import type { ExtensionMessage } from '../shared/messages'
import type { MetaInfo } from '../shared/types'
import { DAILY_QUOTA_UNITS } from '../youtube/quota'
import { t } from '../shared/i18n'
import { send } from './send'

type TestState =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'result'; ok: boolean; text: string }

interface Props {
  apiKey: string
  onApiKeyChange: (key: string) => void
  meta: MetaInfo | null
  onClose: () => void
}

/** Modal settings: API key (show/hide, test) and today's quota. */
export function SettingsPanel({ apiKey, onApiKeyChange, meta, onClose }: Props) {
  const copy = t()
  const [visible, setVisible] = useState(false)
  const [test, setTest] = useState<TestState>({ kind: 'idle' })
  const keyRef = useRef(apiKey)
  keyRef.current = apiKey
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const inputRef = useRef<HTMLInputElement>(null)

  const save = () => send({ type: 'settings:set', settings: { youtubeApiKey: keyRef.current.trim() } })

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      void save()
    }
  }, [])

  const runTest = async () => {
    const key = apiKey.trim()
    if (!key) {
      setTest({ kind: 'result', ok: false, text: copy.apiKeyTestEmpty })
      return
    }
    setTest({ kind: 'testing' })
    const res = (await send({ type: 'apikey:test', apiKey: key })) as ExtensionMessage | undefined
    if (res?.type !== 'apikey:test:reply') {
      setTest({ kind: 'result', ok: false, text: copy.apiKeyTestNetwork })
      return
    }
    if (res.ok) {
      void save()
      setTest({ kind: 'result', ok: true, text: copy.apiKeyTestOk })
      return
    }
    const text =
      res.reason === 'key'
        ? copy.apiKeyTestKey
        : res.reason === 'quota'
          ? copy.apiKeyTestQuota
          : res.reason === 'network'
            ? copy.apiKeyTestNetwork
            : copy.apiKeyTestHttp(res.status)
    setTest({ kind: 'result', ok: false, text })
  }

  const remaining = meta?.quotaRemaining
  const used = meta?.quotaUsed ?? (remaining != null ? DAILY_QUOTA_UNITS - remaining : undefined)

  return (
    <div className="confirm-backdrop" role="presentation" onClick={onClose}>
      <div
        className="confirm-card settings-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="settings-title" className="confirm-title">
          {copy.settingsTitle}
        </p>

        <div className="settings-field">
          <label className="filter-label" htmlFor="settings-api-key">
            {copy.apiKeyLabel}
          </label>
          <div className="settings-key-row">
            <input
              id="settings-api-key"
              ref={inputRef}
              className="search settings-key"
              type={visible ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              placeholder={copy.apiKeyPlaceholder}
              value={apiKey}
              onChange={(e) => {
                onApiKeyChange(e.target.value)
                setTest({ kind: 'idle' })
              }}
              onBlur={() => void save()}
            />
            <button
              type="button"
              className="btn btn-ghost"
              aria-pressed={visible}
              onClick={() => setVisible((v) => !v)}
            >
              {visible ? copy.apiKeyHide : copy.apiKeyShow}
            </button>
          </div>
          <p className="hint">{copy.apiKeyHelp}</p>
          <div className="settings-test-row">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={test.kind === 'testing'}
              data-state={test.kind === 'testing' ? 'loading' : undefined}
              onClick={() => void runTest()}
            >
              {test.kind === 'testing' ? copy.apiKeyTesting : copy.apiKeyTest}
            </button>
            {test.kind === 'result' ? (
              <span className={`settings-result ${test.ok ? 'ok' : 'error'}`} role="status">
                {test.text}
              </span>
            ) : null}
          </div>
        </div>

        <div className="settings-field">
          <span className="filter-label">{copy.settingsQuotaTitle}</span>
          <p className="settings-quota">
            {remaining != null && used != null
              ? copy.settingsQuotaLine(used, remaining, DAILY_QUOTA_UNITS)
              : copy.settingsQuotaUnknown}
          </p>
        </div>

        <div className="confirm-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {copy.settingsClose}
          </button>
        </div>
      </div>
    </div>
  )
}
