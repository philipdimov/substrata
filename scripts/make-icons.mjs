// Generates the app icons (stacked "strata" bands) as PNGs with no dependencies.
// Run once: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [15, 15, 17]
const BANDS = [[245, 158, 11], [239, 68, 68], [139, 92, 246], [236, 72, 153]]

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function png(size, safe) {
  // `safe` = fraction of the canvas kept clear for maskable icons.
  const raw = Buffer.alloc(size * (size * 3 + 1))
  const m = Math.round(size * safe)
  const inner = size - 2 * m
  const bandH = inner / (BANDS.length * 1.5 - 0.5)
  const radius = bandH / 2
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let col = BG
      const ry = y - m
      for (let i = 0; i < BANDS.length; i++) {
        const top = i * bandH * 1.5
        const indent = i * inner * 0.08
        const left = m + indent, right = size - m - (BANDS.length - 1 - i) * inner * 0.08
        if (ry >= top && ry < top + bandH && x >= left && x < right) {
          // rounded ends
          const cy = top + radius
          const dxL = left + radius - x, dxR = x - (right - radius)
          const dy = ry - cy
          if ((dxL > 0 && dxL * dxL + dy * dy > radius * radius) || (dxR > 0 && dxR * dxR + dy * dy > radius * radius)) continue
          col = BANDS[i]
        }
      }
      const o = y * (size * 3 + 1) + 1 + x * 3
      raw[o] = col[0]; raw[o + 1] = col[1]; raw[o + 2] = col[2]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

writeFileSync('public/icon-192.png', png(192, 0.18))
writeFileSync('public/icon-512.png', png(512, 0.18))
writeFileSync('public/icon-maskable-512.png', png(512, 0.26))
writeFileSync('public/apple-touch-icon.png', png(180, 0.18))
console.log('icons written')
