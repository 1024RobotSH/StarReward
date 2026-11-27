/**
 * 生成应用图标（无第三方依赖）：
 * 奶油底圆角方形 + 黄色笑脸星星（绘本卡通风格，PRD 4.1）。
 * 输出：public/icons/icon-180.png（iOS apple-touch-icon）、icon-192.png、icon-512.png。
 * 用法：node scripts/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = join(__dirname, '..', 'public', 'icons')

// ---------- 最小 PNG 编码器 ----------

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length)
  return out
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type: RGBA
  const stride = size * 4
  const raw = Buffer.alloc(size * (1 + stride))
  for (let y = 0; y < size; y++) {
    raw[y * (1 + stride)] = 0 // filter: none
    rgba.copy(raw, y * (1 + stride) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ---------- 图标绘制（4x 超采样抗锯齿） ----------

const CREAM = [0xff, 0xf7, 0xe8]
const SUN = [0xff, 0xd5, 0x4f]
const COCOA = [0x6b, 0x4f, 0x3a]

function starPolygon(cx, cy, outer, inner) {
  const pts = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return pts
}

function pointInPolygon(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function inRoundedRect(x, y, size, radius) {
  const min = radius
  const max = size - radius
  if (x >= min && x <= max && y >= 0 && y <= size) return true
  if (y >= min && y <= max && x >= 0 && x <= size) return true
  const corners = [
    [min, min],
    [max, min],
    [min, max],
    [max, max],
  ]
  for (const [cx, cy] of corners) {
    const dx = x - cx
    const dy = y - cy
    if (dx * dx + dy * dy <= radius * radius) return true
  }
  return false
}

function drawIcon(size) {
  const SS = 4
  const big = size * SS
  const px = Buffer.alloc(big * big * 4)
  const cx = big / 2
  const cy = big / 2
  const radius = big * 0.22
  const pts = starPolygon(cx, cy, big * 0.3, big * 0.126)
  // 眼睛
  const eyeDx = big * 0.1
  const eyeDy = big * 0.045
  const eyeR = big * 0.032
  // 微笑（下半圆弧）
  const smileCy = cy + big * 0.045
  const smileR = big * 0.075
  const smileBand = big * 0.02

  for (let y = 0; y < big; y++) {
    for (let x = 0; x < big; x++) {
      const i = (y * big + x) * 4
      if (!inRoundedRect(x, y, big, radius)) {
        px[i + 3] = 0
        continue
      }
      let color = CREAM
      if (pointInPolygon(x, y, pts)) color = SUN
      const inEye = (ex, ey) => (x - ex) ** 2 + (y - ey) ** 2 <= eyeR * eyeR
      if (inEye(cx - eyeDx, cy - eyeDy) || inEye(cx + eyeDx, cy - eyeDy)) color = COCOA
      const d = Math.hypot(x - cx, y - smileCy)
      if (y > smileCy && Math.abs(d - smileR) <= smileBand) color = COCOA
      px[i] = color[0]
      px[i + 1] = color[1]
      px[i + 2] = color[2]
      px[i + 3] = 255
    }
  }

  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * big + (x * SS + sx)) * 4
          r += px[i]
          g += px[i + 1]
          b += px[i + 2]
          a += px[i + 3]
        }
      }
      const n = SS * SS
      const o = (y * size + x) * 4
      out[o] = Math.round(r / n)
      out[o + 1] = Math.round(g / n)
      out[o + 2] = Math.round(b / n)
      out[o + 3] = Math.round(a / n)
    }
  }
  return encodePng(size, out)
}

mkdirSync(outDir, { recursive: true })
for (const size of [180, 192, 512]) {
  writeFileSync(join(outDir, `icon-${size}.png`), drawIcon(size))
  console.log(`generated icon-${size}.png`)
}
console.log('done')
