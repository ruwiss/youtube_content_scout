import type { ExtensionMessage } from '../shared/messages'
import { KEEPALIVE_PORT } from '../shared/constants'
import { hydrateLocale, t } from '../shared/i18n'
import { runExtraction } from './extract-channels'

let extractRunning = false
let abort: AbortController | null = null

function send(msg: ExtensionMessage): void {
  try {
    chrome.runtime.sendMessage(msg).catch(() => {})
  } catch {
    // extension context invalidated
  }
}

async function handleExtract(): Promise<void> {
  if (extractRunning) return
  extractRunning = true
  abort = new AbortController()
  await hydrateLocale()
  const port = chrome.runtime.connect({ name: KEEPALIVE_PORT })

  try {
    const channels = await runExtraction((found, status, batch) => {
      send({
        type: 'extract:progress',
        progress: { found, status },
        batch,
      })
    }, abort.signal)

    send({ type: 'extract:complete', channels })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    if ((e as Error)?.name === 'AbortError') {
      send({ type: 'extract:error', message: t().scanCancelled })
    } else {
      send({ type: 'extract:error', message })
    }
  } finally {
    extractRunning = false
    abort = null
    try {
      port.disconnect()
    } catch {
      /* ignore */
    }
  }
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  if (!message?.type) return

  if (message.type === 'ping') {
    sendResponse({ type: 'pong' })
    return true
  }

  if (message.type === 'extract:start') {
    void handleExtract()
    sendResponse({ ok: true })
    return true
  }

  if (message.type === 'extract:cancel') {
    abort?.abort()
    sendResponse({ ok: true })
    return true
  }

  return false
})
