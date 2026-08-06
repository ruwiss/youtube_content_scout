import { SELECTORS } from './selectors'

export interface ScrollOptions {
  signal?: AbortSignal
  maxIterations?: number
  onTick?: (cardCount: number) => void
}

function cardCount(): number {
  return document.querySelectorAll(SELECTORS.channelCard).length
}

function hasSpinner(): boolean {
  return Boolean(document.querySelector(SELECTORS.continuation))
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const t = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t)
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })
}

/**
 * Infinite-scroll the subscriptions channel list until cards plateau.
 */
export async function autoScrollSubscriptionsFeed(opts: ScrollOptions = {}): Promise<number> {
  const maxIterations = opts.maxIterations ?? 800
  let stable = 0
  let last = cardCount()
  let iterations = 0

  while (iterations < maxIterations) {
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')

    window.scrollTo(0, document.documentElement.scrollHeight)
    iterations++
    await sleep(1400, opts.signal)

    const count = cardCount()
    opts.onTick?.(count)

    if (count <= last) {
      stable++
      if (stable >= 3 && hasSpinner()) {
        // still loading
        stable = Math.min(stable, 2)
      }
      // nudge to unstick lazy load
      if (stable === 4) {
        window.scrollBy(0, -800)
        await sleep(600, opts.signal)
        window.scrollTo(0, document.documentElement.scrollHeight)
      }
      if (stable >= 12 && !hasSpinner()) break
      if (stable >= 20) break
    } else {
      stable = 0
      last = count
    }
  }

  return cardCount()
}
