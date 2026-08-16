import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = join(__dirname, '..', 'public', 'icons')
mkdirSync(outDir, { recursive: true })

// Aurora paper / accent — matches tokens.css
const PAPER = [0x12, 0x19, 0x1b]
const ACCENT = [0x5e, 0xd5, 0xd4]

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type)
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function inRoundRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false
  const lx = x - rx
  const ly = y - ry
  if (lx >= radius && lx < rw - radius) return true
  if (ly >= radius && ly < rh - radius) return true
  const cx = lx < radius ? radius : rw - radius
  const cy = ly < radius ? radius : rh - radius
  return (lx - cx) ** 2 + (ly - cy) ** 2 <= radius ** 2
}

function png(size) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const pad = size < 24 ? 2 : Math.round(size * 0.18)
  const gap = Math.max(1, Math.round(size * 0.06))
  const barW = Math.max(2, Math.floor((size - pad * 2 - gap * 2) / 3))
  const maxH = size - pad * 2
  const heights = [0.38, 0.64, 1].map((t) => Math.max(2, Math.round(maxH * t)))
  const radius = Math.max(0.6, size * 0.04)
  const totalW = barW * 3 + gap * 2
  const originX = Math.round((size - totalW) / 2)
  const bars = heights.map((h, i) => ({
    x: originX + i * (barW + gap),
    y: size - pad - h,
    w: barW,
    h,
  }))

  const rowSize = 1 + size * 3
  const raw = Buffer.alloc(rowSize * size)
  for (let y = 0; y < size; y++) {
    const row = y * rowSize
    raw[row] = 0
    for (let x = 0; x < size; x++) {
      const i = row + 1 + x * 3
      const on = bars.some((b) => inRoundRect(x + 0.5, y + 0.5, b.x, b.y, b.w, b.h, radius))
      const [r, g, b] = on ? ACCENT : PAPER
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
    }
  }

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const s of [16, 48, 128]) {
  writeFileSync(join(outDir, `icon${s}.png`), png(s))
}
console.log('icons written to', outDir)
