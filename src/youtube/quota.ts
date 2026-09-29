/** Default YouTube Data API daily quota. Resets at midnight Pacific Time. */
export const DAILY_QUOTA_UNITS = 10_000

export function pacificDateKey(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function quotaRemaining(used: number, cap = DAILY_QUOTA_UNITS): number {
  if (!Number.isFinite(used) || used <= 0) return cap
  return Math.max(0, cap - Math.floor(used))
}
