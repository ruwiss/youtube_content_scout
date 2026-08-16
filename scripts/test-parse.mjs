import {
  isCompactCountText,
  parseDurationToSeconds,
  parseRelativeDate,
  parseViewCount,
  pickPublishedAt,
  parseLengthSecondsFromHtml,
  titleLooksLikeShort,
} from '../src/shared/parse-helpers.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const views = [
  ['91 B görüntüleme', 91_000],
  ['5,5 B görüntüleme', 5_500],
  ['10 B görüntüleme', 10_000],
  ['1,2 Mn görüntüleme', 1_200_000],
  ['65M views', 65_000_000],
  ['1.2M views', 1_200_000],
  ['12,345 views', 12_345],
  ['812 views', 812],
  ['1.2 million views', 1_200_000],
  ['3 bin görüntüleme', 3_000],
]

for (const [text, expected] of views) {
  const got = parseViewCount(text)
  assert(got === expected, `views "${text}" expected ${expected} got ${got}`)
}

assert(isCompactCountText('91 B'), 'compact 91 B')
assert(isCompactCountText('65M'), 'compact 65M')
assert(!isCompactCountText('4 days ago'), 'not compact date')

const now = Date.parse('2026-08-13T12:00:00Z')
const dates = [
  ['4 days ago', 4],
  ['5 saat önce', 0],
  ['1 gün önce', 1],
  ['an hour ago', 0],
  ['a day ago', 1],
  ['yesterday', 1],
  ['dün', 1],
  ['2 weeks ago', 14],
  ['9 Ağu 2026', 4],
  ['Aug 9, 2026', 4],
]

for (const [text, days] of dates) {
  const got = parseRelativeDate(text, now)
  assert(got != null, `date "${text}" should parse`)
  const diffDays = Math.round((now - got) / 86_400_000)
  if (days >= 1) {
    assert(
      Math.abs(diffDays - days) <= 1,
      `date "${text}" expected ~${days}d got ${diffDays}d`,
    )
  }
}

const a11y = pickPublishedAt(
  ['Best of 08/15/2023 concert by Channel 2 days ago 1.2K views'],
  now,
)
assert(a11y != null, 'a11y label should parse')
assert(Math.round((now - a11y) / 86_400_000) === 2, 'relative wins over title date')

const undated = pickPublishedAt(['91 B görüntüleme', 'Some Channel'], now)
assert(undated == null, 'views/name should not become a date')

const abs = pickPublishedAt(['Aug 9, 2026'], now)
assert(abs != null, 'short absolute date')

assert(parseDurationToSeconds('10:23') === 623, 'clock duration')
assert(parseDurationToSeconds('1:02:03') === 3723, 'hms duration')
assert(parseDurationToSeconds('12 minutes, 34 seconds') === 754, 'spoken duration')
assert(parseDurationToSeconds('1 saat 2 dakika') === 3720, 'tr spoken duration')
assert(parseDurationToSeconds('LIVE') == null, 'LIVE is not duration')
assert(parseDurationToSeconds('0:45') === 45, 'sub-minute duration')
assert(titleLooksLikeShort('Salatalık Salatası Tarifi #shorts #shortsvideo'), 'hash shorts')
assert(parseDurationToSeconds('3:00') === 180, '3 min clock')
assert(
  parseLengthSecondsFromHtml('ytInitialPlayerResponse = {"videoDetails":{"lengthSeconds":"3471"}}'),
  'watch html length',
)
assert(parseLengthSecondsFromHtml('ytInitialPlayerResponse = {"videoDetails":{"lengthSeconds":"3471"}}') === 3471, 'watch html 3471')
assert(parseDurationToSeconds('3:01') === 181, 'just over 3 min')
assert(titleLooksLikeShort('[SHORTS] clip'), 'bracket shorts')
assert(!titleLooksLikeShort('Short introduction to rust'), 'short word is not a short')
assert(parseDurationToSeconds('2026') == null, 'year is not duration')

console.log('parse tests ok', views.length, 'views,', dates.length, 'dates')
