import { effectivePublishedAt, filterAndSortVideos } from '../src/shared/filter-sort.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const now = Date.parse('2026-09-29T12:00:00Z')
const fetchedAt = now - 17 * 3_600_000

function video(partial) {
  return {
    videoId: 'vid',
    channelId: 'UC',
    channelName: 'c',
    title: 't',
    viewCount: 1_100_000,
    thumbnailUrl: '',
    isShort: false,
    fetchedAt,
    ...partial,
  }
}

const old = video({
  videoId: 'old',
  title: 'How I Make Videos for Programmers',
  publishedAt: Date.parse('2020-08-14T17:56:57Z'),
})

const healed = effectivePublishedAt(old)
assert(
  healed === old.publishedAt,
  `2020 publish date must stay 2020, got ${new Date(healed).toISOString()}`,
)

const svelte = video({
  videoId: 'svelte',
  title: 'React VS Svelte',
  publishedAt: Date.parse('2023-06-30T22:44:14Z'),
})
assert(
  effectivePublishedAt(svelte) === svelte.publishedAt,
  '2023 publish date must not be replaced with fetch time',
)

const recent = video({
  videoId: 'recent',
  title: 'DHH has gone completely off the rails',
  publishedAt: now - 17 * 3_600_000,
  viewCount: 50_000,
})

for (const days of [1, 7]) {
  const shown = filterAndSortVideos([old, svelte, recent], { days, hideShorts: false, now })
  const ids = shown.map((v) => v.videoId)
  assert(!ids.includes('old'), `${days}d filter included a 2020 video`)
  assert(!ids.includes('svelte'), `${days}d filter included a 2023 video`)
  assert(ids.includes('recent'), `${days}d filter dropped a 17h-old video`)
}

const undated = video({ videoId: 'undated', publishedAt: 0 })
const dayList = filterAndSortVideos([undated, recent], { days: 1, hideShorts: false, now })
assert(
  !dayList.some((v) => v.videoId === 'undated'),
  'missing publish date must not pass the 1-day filter',
)

console.log('date filter tests ok')
