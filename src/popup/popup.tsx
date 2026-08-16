import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { ExtensionMessage } from '../shared/messages'
import { APP_NAME } from '../shared/constants'
import { BrandMark } from '../shared/BrandMark'
import { LocaleSwitch } from '../shared/LocaleSwitch'
import {
  applyDocumentLocale,
  hydrateLocale,
  persistLocale,
  t,
  type Locale,
} from '../shared/i18n'
import './popup.css'

function send<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>
}

function Popup() {
  const [locale, setLocale] = useState<Locale>('en')
  const copy = t()

  useEffect(() => {
    void hydrateLocale().then((next) => {
      applyDocumentLocale(next)
      setLocale(next)
    })
  }, [])

  const changeLocale = (next: Locale) => {
    void persistLocale(next)
    applyDocumentLocale(next)
    setLocale(next)
  }

  const openDashboard = async () => {
    await send({ type: 'dashboard:open' })
    window.close()
  }

  return (
    <div className="popup">
      <div className="popup-head">
        <div className="brand">
          <BrandMark size={22} />
          <span className="wordmark">{APP_NAME}</span>
        </div>
        <LocaleSwitch locale={locale} onChange={changeLocale} />
      </div>
      <p className="lede">{copy.popupLede}</p>
      <button className="go" type="button" onClick={() => void openDashboard()}>
        {copy.popupOpen}
      </button>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
)
