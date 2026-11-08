import type { ExtensionMessage } from '../shared/messages'

/** Message to the service worker. Resolves to undefined if the worker is gone. */
export function send<T = unknown>(msg: ExtensionMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg).catch(() => undefined) as Promise<T>
}
