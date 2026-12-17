import {
  channelBaseline,
  isEarlyScore,
  parseVideoInput,
  sortThumbs,
  thumbImageUrls,
  thumbScore,
  viewsGained,
} from '../src/shared/saved-thumbs.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const DAY = 86_400_000
const now = Date.parse('2026-12-17T12:00:00Z')
const id = 'dQw4w9WgXcQ'

for (const link of [
  id,
  `https://www.youtube.com/watch?v=${id}&t=10s`,
  `https://www.youtube.com/watch?list=PL1&v=${id}`,
  `youtu.be/${id}?si=abc`,
  `https://m.youtube.com/live/${id}`,
]) {
  assert(parseVideoInput(link)?.videoId === id, `video link: ${link}`)
}
assert(parseVideoInput(`https://www.youtube.com/shorts/${id}`)?.isShort, 'shorts link')
for (const bad of ['', 'hello', 'https://www.youtube.com/@name', `https://evil.com/watch?v=${id}`]) {
  assert(parseVideoInput(bad) === null, `not a video: ${bad}`)
}

const custom = `https://i.ytimg.com/vi/${id}/hq720_custom_2.jpg?sqp=x`
assert(thumbImageUrls({ videoId: id, isShort: false }, custom)[0] === custom, 'A/B cover first')
assert(
  !thumbImageUrls({ videoId: id, isShort: false }, 'https://evil.com/x_custom_1.jpg').some((u) =>
    u.includes('evil'),
  ),
  'foreign image ignored',
)

const upload = (videoId, views, ageDays, isShort = false) => ({
  videoId,
  views,
  isShort,
  publishedAt: now - ageDays * DAY,
})
const samples = [
  upload('a', 100, 10),
  upload('b', 200, 20),
  upload('c', 300, 30),
  upload('new', 5, 1),
  upload('short', 9_999, 15, true),
  upload('self', 50_000, 12),
]
const video = { videoId: 'self', isShort: false }
assert(channelBaseline(samples, video, now) === 200, 'skips itself, Shorts and fresh uploads')
assert(channelBaseline(samples.slice(0, 2), video, now) === undefined, 'too few samples')

const thumb = {
  videoId: 'self',
  savedAt: now - 30 * DAY,
  publishedAt: now - 32 * DAY,
  baselineViews: 200,
  views: 1_000,
  statsAt: now,
  firstViews: 400,
  firstStatsAt: now - 30 * DAY,
}
assert(thumbScore(thumb) === 5, 'score')
assert(viewsGained(thumb) === 600, 'gain since first reading')
assert(!isEarlyScore(thumb), 'settled after a month')
assert(isEarlyScore({ ...thumb, statsAt: thumb.firstStatsAt }), 'early two days in')

const noScore = { videoId: 'x', savedAt: now }
assert(sortThumbs([noScore, thumb], 'score')[0] === thumb, 'missing score goes last')
assert(sortThumbs([thumb, noScore], 'saved')[0] === noScore, 'newest save first')

console.log('thumbs ok')
