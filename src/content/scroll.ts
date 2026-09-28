import { SELECTORS } from './selectors'

export interface ScrollOptions {
  signal?: AbortSignal
  onTick?: () => number | Promise<number>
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

function scrollableParent(el: Element | null): HTMLElement | null {
  let n = el?.parentElement ?? null
  while (n && n !== document.body) {
    const style = getComputedStyle(n)
    if (/(auto|scroll)/.test(style.overflowY) && n.scrollHeight > n.clientHeight + 80) return n
    n = n.parentElement
  }
  return (document.scrollingElement as HTMLElement | null) ?? null
}

function scrollFeed(): void {
  const cards = document.querySelectorAll(SELECTORS.channelCard)
  const last = cards[cards.length - 1] as HTMLElement | undefined
  const scroller = scrollableParent(last ?? document.querySelector('ytd-browse'))
  const step = Math.max(480, window.innerHeight * 0.85)
  if (scroller && scroller !== document.body && scroller !== document.documentElement) {
    scroller.scrollTop = Math.min(scroller.scrollTop + step, scroller.scrollHeight)
    return
  }
  window.scrollBy(0, step)
}

function continuationPending(): boolean {
  const nodes = document.querySelectorAll(SELECTORS.continuation)
  for (const el of nodes) {
    const r = el.getBoundingClientRect()
    if (r.height > 2 && r.bottom > 0 && r.top < window.innerHeight + 240) return true
  }
  return false
}

export async function autoScrollSubscriptionsFeed(opts: ScrollOptions = {}): Promise<number> {
  const started = Date.now()
  let last = -1
  let stable = 0
  let best = 0

  while (Date.now() - started < 45_000) {
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    scrollFeed()
    await sleep(continuationPending() ? 900 : 420, opts.signal)
    const count = (await opts.onTick?.()) ?? 0
    if (count > best) best = count
    if (count <= last && !continuationPending()) {
      stable++
      if (stable >= 3) break
    } else if (count > last) {
      stable = 0
      last = count
    }
  }

  return best
}
