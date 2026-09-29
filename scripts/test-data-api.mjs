import { parseIsoDuration, uploadsPlaylistId } from '../src/youtube/data-api.ts'
import { pacificDateKey, quotaRemaining, DAILY_QUOTA_UNITS } from '../src/youtube/quota.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

assert(uploadsPlaylistId('UCee3jrGUdb2ovrE7v4ncH3Q') === 'UUee3jrGUdb2ovrE7v4ncH3Q', 'uploads playlist')
assert(uploadsPlaylistId('@handle') == null, 'handle is not a playlist id')
assert(parseIsoDuration('PT1H2M3S') === 3723, 'hms')
assert(parseIsoDuration('PT15M') === 900, 'minutes')
assert(parseIsoDuration('PT45S') === 45, 'seconds')
assert(parseIsoDuration('P1D') == null, 'date-only is not a duration')
assert(quotaRemaining(0) === DAILY_QUOTA_UNITS, 'full quota')
assert(quotaRemaining(1200) === 8800, 'spent')
assert(quotaRemaining(99_999) === 0, 'over cap')

const winter = Date.parse('2026-01-15T07:30:00Z')
const summer = Date.parse('2026-07-15T06:30:00Z')
assert(pacificDateKey(winter) === '2026-01-14', 'PT is behind UTC in winter')
assert(pacificDateKey(summer) === '2026-07-14', 'PT is behind UTC in summer')

console.log('data api tests ok')
