import type { Channel, VideoRow } from '../shared/types'
import { APP_NAME } from '../shared/constants'
import { videoVelocity } from '../shared/filter-sort'

interface ExportRecord {
  title: string
  url: string
  channel: string
  publishedAt: string
  views: number
  velocity: number | null
  outlierScore: number | null
  subRatio: number | null
  momentum: number | null
  durationSeconds: number | null
}

const COLUMNS: Array<keyof ExportRecord> = [
  'title',
  'url',
  'channel',
  'publishedAt',
  'views',
  'velocity',
  'outlierScore',
  'subRatio',
  'momentum',
  'durationSeconds',
]

const round = (n: number | undefined, digits = 3): number | null =>
  n != null && Number.isFinite(n) ? Number(n.toFixed(digits)) : null

function toRecord(v: VideoRow): ExportRecord {
  return {
    title: v.title,
    url: `https://www.youtube.com/watch?v=${v.videoId}`,
    channel: v.channelName,
    publishedAt: v.publishedAt > 0 ? new Date(v.publishedAt).toISOString() : '',
    views: v.viewCount,
    velocity: round(videoVelocity(v), 2),
    outlierScore: round(v.outlierScore),
    subRatio: round(v.subRatio, 5),
    momentum: round(v.momentum, 2),
    durationSeconds: v.durationSeconds != null && v.durationSeconds > 0 ? v.durationSeconds : null,
  }
}

function csvCell(value: string | number | null): string {
  if (value == null) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV with a UTF-8 BOM so Excel reads non-ASCII (Turkish) characters correctly. */
export function videosToCsv(videos: VideoRow[]): string {
  const rows = [COLUMNS.join(',')]
  for (const v of videos) {
    const rec = toRecord(v)
    rows.push(COLUMNS.map((c) => csvCell(rec[c])).join(','))
  }
  return '﻿' + rows.join('\r\n') + '\r\n'
}

export function videosToJson(videos: VideoRow[]): string {
  return JSON.stringify(videos.map(toRecord), null, 2)
}

export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function exportVideos(videos: VideoRow[], format: 'csv' | 'json'): void {
  const stamp = new Date().toISOString().slice(0, 10)
  if (format === 'csv') {
    downloadText(`contentscout-videos-${stamp}.csv`, videosToCsv(videos), 'text/csv')
  } else {
    downloadText(`contentscout-videos-${stamp}.json`, videosToJson(videos), 'application/json')
  }
}

/** Active-channel backup file (the format the importer reads back). */
export function exportChannelBackup(channels: Channel[]): void {
  const payload = {
    app: APP_NAME,
    kind: 'channel-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    channels: channels.map((c) => ({
      channelId: c.channelId,
      handle: c.handle,
      name: c.name,
      url: c.url,
    })),
  }
  downloadText(
    `contentscout-channels-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    'application/json',
  )
}

/** Parse a channel backup file. Throws when it holds nothing usable. */
export function parseChannelBackup(text: string): { channelIds: string[]; handles: string[] } {
  const data = JSON.parse(text) as {
    channels?: Array<{ channelId?: unknown; handle?: unknown }>
  }
  if (!Array.isArray(data?.channels)) throw new Error('bad backup')
  const channelIds = data.channels.map((c) => String(c?.channelId ?? '')).filter((s) => s.startsWith('UC'))
  const handles = data.channels.map((c) => String(c?.handle ?? '')).filter((s) => s.startsWith('@'))
  if (!channelIds.length && !handles.length) throw new Error('bad backup')
  return { channelIds, handles }
}
