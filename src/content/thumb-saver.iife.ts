import type { ExtensionMessage } from '../shared/messages'
import { hydrateLocale, t } from '../shared/i18n'
import { parseVideoInput } from '../shared/saved-thumbs'

/**
 * One floating "save thumbnail" button that follows the hovered cover.
 * It relies only on a video link holding an image, not on YouTube's element
 * names, and lives in a shadow root so neither side's styles leak.
 */

interface Target {
  link: HTMLAnchorElement
  image: HTMLImageElement
  videoId: string
}

type State = 'idle' | 'busy' | 'saved'

const ICONS: Record<State, string> = {
  idle: 'M2.5 3.5h11v9h-11zM8 5.5v5M5.500 8h5',
  busy: 'M8 2.500a5.500 5.500 0 1 0 5.500 5.500',
  saved: 'M2.500 8.500l3.500 3.500 7.500-8',
}

const CSS = `
  :host { all: initial; }
  button {
    position: fixed; z-index: 2147483646; display: none; place-items: center;
    width: 34px; height: 34px; padding: 0; border: 1px solid rgba(255,255,255,.35);
    background: rgba(15,15,15,.88); color: #fff; cursor: pointer;
  }
  button.on { display: grid; }
  button:hover { background: #fff; color: #0f0f0f; }
  button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  button[data-state="saved"] { background: #fff; color: #0f0f0f; cursor: default; }
  button[data-state="busy"] { cursor: progress; }
  button[data-state="busy"] svg { animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  div {
    position: fixed; z-index: 2147483647; left: 24px; bottom: 24px; max-width: 320px;
    padding: 12px 16px; background: #0f0f0f; color: #fff; border: 1px solid #555;
    font: 500 14px/1.4 Roboto, Arial, sans-serif; display: none;
  }
  div.on { display: block; }
  div.error { border-color: #ff8a80; }
`

let target: Target | null = null
let toastTimer: ReturnType<typeof setTimeout> | undefined
const busy = new Set<string>()
const saved = new Set<string>()
let savedLoaded = false

const host = document.createElement('contentscout-thumb-saver')
const root = host.attachShadow({ mode: 'closed' })
const style = document.createElement('style')
style.textContent = CSS
const button = document.createElement('button')
button.type = 'button'
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.setAttribute('viewBox', '0 0 16 16')
svg.setAttribute('width', '18')
svg.setAttribute('height', '18')
svg.setAttribute('aria-hidden', 'true')
const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
for (const [k, v] of Object.entries({
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.5',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
})) {
  path.setAttribute(k, v)
}
svg.append(path)
button.append(svg)
const toast = document.createElement('div')
toast.setAttribute('role', 'status')
root.append(style, button, toast)

function showToast(text: string, ok: boolean): void {
  toast.textContent = text
  toast.className = ok ? 'on' : 'on error'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.className = ''), ok ? 2_500 : 6_000)
}

function render(): void {
  if (!target) {
    button.className = ''
    return
  }
  const state: State = saved.has(target.videoId) ? 'saved' : busy.has(target.videoId) ? 'busy' : 'idle'
  const label = state === 'saved' ? t().thumbAlreadySaved : t().thumbSave
  button.dataset.state = state
  button.title = label
  button.setAttribute('aria-label', label)
  path.setAttribute('d', ICONS[state])
  place()
}

/** Keep the button on the cover while the page scrolls under it. */
function place(): void {
  if (!target) return
  const r = target.image.getBoundingClientRect()
  if (!target.image.isConnected || r.width < 90 || r.bottom < 60 || r.top > innerHeight) {
    target = null
    button.className = ''
    return
  }
  button.style.left = `${r.left + 8}px`
  button.style.top = `${Math.max(r.top, 56) + 8}px`
  button.className = 'on'
}

function findTarget(el: Element): Target | null {
  const link = el.closest<HTMLAnchorElement>('a[href*="/watch?v="], a[href*="/shorts/"]')
  const ref = link && parseVideoInput(link.href)
  if (!ref) return null
  for (const image of link.querySelectorAll('img')) {
    // Anything narrower is an avatar or an icon.
    if (image.getBoundingClientRect().width >= 90) return { link, image, videoId: ref.videoId }
  }
  return null
}

function isOverTarget(e: PointerEvent): boolean {
  if (!target) return false
  const r = target.image.getBoundingClientRect()
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
}

/** Saved ids, read once per page on the first hover. */
function loadSaved(): void {
  if (savedLoaded) return
  savedLoaded = true
  void ask({ type: 'thumbs:list' }).then((res) => {
    if (res?.type !== 'thumbs:list:reply') return
    saved.clear()
    for (const x of res.thumbs) saved.add(x.videoId)
    render()
  })
}

/** Undefined when the worker is unreachable, e.g. the extension was reloaded under this page. */
async function ask(
  msg: ExtensionMessage,
): Promise<ExtensionMessage | { type: 'error'; error: string } | undefined> {
  try {
    const res = await chrome.runtime.sendMessage(msg)
    return res?.error ? { type: 'error', error: String(res.error) } : res
  } catch {
    return undefined
  }
}

async function save(): Promise<void> {
  if (!target) return
  const { videoId, link, image } = target
  if (saved.has(videoId) || busy.has(videoId)) return
  busy.add(videoId)
  render()
  const res = await ask({
    type: 'thumbs:save',
    input: link.href.includes(videoId) ? link.href : videoId,
    title: link.title || image.alt || undefined,
    imageUrl: image.currentSrc || image.src,
  })
  busy.delete(videoId)
  if (res?.type === 'thumbs:save:reply') {
    saved.add(videoId)
    showToast(res.existed ? t().thumbAlreadySaved : t().thumbSaved, true)
  } else {
    showToast(res?.type === 'error' ? res.error : t().thumbReloadPage, false)
  }
  render()
}

document.addEventListener(
  'pointerover',
  (e) => {
    const el = e.composedPath()[0]
    if (e.target === host || !(el instanceof Element)) return
    const next = findTarget(el)
    if (next) {
      loadSaved()
      target = next
      render()
    } else if (target && !isOverTarget(e)) {
      // Still over the cover = YouTube's inline preview player slid on top of it.
      target = null
      render()
    }
  },
  { capture: true, passive: true },
)
// Back from the dashboard: covers may have been deleted or the language changed there.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return
  savedLoaded = false
  void hydrateLocale()
})
document.addEventListener('scroll', place, { capture: true, passive: true })
document.addEventListener('yt-navigate-finish', () => {
  target = null
  render()
})

for (const type of ['click', 'mousedown', 'pointerdown'] as const) {
  button.addEventListener(type, (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (type === 'click') void save()
  })
}

chrome.runtime.onMessage.addListener((msg: ExtensionMessage) => {
  if (msg?.type === 'thumbs:toast') showToast(msg.text, msg.ok)
})

void hydrateLocale()
document.documentElement.append(host)
