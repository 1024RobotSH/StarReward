/**
 * 生成应用图标（无第三方依赖，纯 JS 软件光栅化 + 超采样抗锯齿）。
 *
 * 设计依据：App 图标优化稿 方案 B（Requirements/starwish-icon-B.svg）——
 * 满幅方形珊瑚橙渐变底 + 奶油色笑脸星星（深色投影 + 细描边）+ 右上小闪光。
 * 满幅方形背景由系统套圆角遮罩（避免双圆角/白边）。
 *
 * 输出：
 *   public/icons/apple-touch-icon.png      180×180（iPhone 主屏 @3x）
 *   public/icons/apple-touch-icon-120.png  120×120（旧机型 @2x）
 *   public/icons/apple-touch-icon-167.png  167×167（iPad）
 *   public/icons/icon-192.png              192×192（PWA any）
 *   public/icons/icon-512.png              512×512（PWA any）
 *   public/icons/maskable-512.png          512×512（Android 自适应，主体中央 80% 安全区）
 *   public/favicon.svg                     矢量 favicon
 *
 * 用法：node scripts/generate-icons.mjs
 * 脚本末尾自动回读 PNG 并采样关键像素校验渲染正确性。
 */
import { deflateSync, inflateSync } from 'node:zlib'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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

/** 回读 PNG：{ size, rgba }（仅支持本编码器产出的 filter-none 单 IDAT PNG） */
function decodePng(buf) {
  let off = 8
  let size = 0
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    if (type === 'IHDR') size = buf.readUInt32BE(off + 8)
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len))
    off += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = size * 4
  const rgba = Buffer.alloc(size * stride)
  for (let y = 0; y < size; y++) {
    const src = y * (1 + stride) + 1
    raw.copy(rgba, y * stride, src, src + stride)
  }
  return { size, rgba }
}

// ---------- 方案 B 设计常量（0..1 归一化，源自 starwish-icon-B.svg） ----------

const BG_STOPS = [
  { t: 0, c: [0xff, 0xae, 0x86] },
  { t: 0.55, c: [0xff, 0x92, 0x70] },
  { t: 1, c: [0xff, 0x7a, 0x59] },
]
const GLOW = { cx: 430 / 1024, cy: 360 / 1024, r: 420 / 1024, a: 0.28 }
const STAR_PTS = [
  [512, 190], [594, 397], [816, 411], [645, 553], [700, 769],
  [512, 650], [324, 769], [379, 553], [208, 411], [430, 397],
].map(([x, y]) => [x / 1024, y / 1024])
const STAR_SHADOW = { dy: 20 / 1024, c: [0xd9, 0x67, 0x49], a: 0.45 }
const STAR_FILL = [0xff, 0xf9, 0xe8]
const STAR_STROKE = { c: [0xff, 0xe4, 0xb8], w: 6 / 1024, a: 0.7 }
const EYES = [
  { cx: 430 / 1024, cy: 500 / 1024, r: 25 / 1024 },
  { cx: 594 / 1024, cy: 500 / 1024, r: 25 / 1024 },
]
const EYE_COLOR = [0x7a, 0x46, 0x36]
const SMILE = {
  p0: [430 / 1024, 585 / 1024],
  c: [512 / 1024, 660 / 1024],
  p1: [594 / 1024, 585 / 1024],
  w: 22 / 1024,
}
const SPARKLE_PTS = [
  [760, 230], [772, 262], [804, 274], [772, 286],
  [760, 318], [748, 286], [716, 274], [748, 262],
].map(([x, y]) => [x / 1024, y / 1024])
const SPARKLE = { c: [0xff, 0xf1, 0xc9], a: 0.9 }
const DOT = { cx: 248 / 1024, cy: 330 / 1024, r: 9 / 1024, a: 0.7 }

// ---------- 几何工具 ----------

function pointInPolygon(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** 点到多边形边界的最小距离（0..1 坐标） */
function distToPolygon(x, y, pts) {
  let min = Infinity
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const d = distToSegment(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1])
    if (d < min) min = d
  }
  return min
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax
  const aby = by - ay
  const len2 = abx * abx + aby * aby
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t))
}

/** 二次贝塞尔曲线采样点（0..1 坐标） */
function sampleBezier(p0, c, p1, n) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const mt = 1 - t
    pts.push([
      mt * mt * p0[0] + 2 * mt * t * c[0] + t * t * p1[0],
      mt * mt * p0[1] + 2 * mt * t * c[1] + t * t * p1[1],
    ])
  }
  return pts
}

function blend(color, src, alpha) {
  color[0] = Math.round(color[0] + (src[0] - color[0]) * alpha)
  color[1] = Math.round(color[1] + (src[1] - color[1]) * alpha)
  color[2] = Math.round(color[2] + (src[2] - color[2]) * alpha)
}

// ---------- 图标绘制 ----------

/** 超采样比例：小尺寸 4x，512 用 2x（保证质量同时控制耗时） */
function supersampleFor(size) {
  return size <= 192 ? 4 : 2
}

function drawIcon(size) {
  const SS = supersampleFor(size)
  const big = size * SS
  const px = Buffer.alloc(big * big * 4)

  // 预计算（big 坐标系）
  const starPts = STAR_PTS.map(([x, y]) => [x * big, y * big])
  const sparklePts = SPARKLE_PTS.map(([x, y]) => [x * big, y * big])
  const shadowDy = STAR_SHADOW.dy * big
  const strokeHalf = (STAR_STROKE.w / 2) * big
  const smileHalf = (SMILE.w / 2) * big
  const smilePts = sampleBezier(SMILE.p0, SMILE.c, SMILE.p1, 160).map(([x, y]) => [x * big, y * big])
  const glowCx = GLOW.cx * big
  const glowCy = GLOW.cy * big
  const glowR = GLOW.r * big
  const eyes = EYES.map((e) => ({ cx: e.cx * big, cy: e.cy * big, r: e.r * big }))
  const dotR = DOT.r * big
  const dotCx = DOT.cx * big
  const dotCy = DOT.cy * big
  // 微笑包围盒（含线宽）
  const smileBbox = {
    minX: Math.min(SMILE.p0[0], SMILE.p1[0]) * big - smileHalf - 2,
    maxX: Math.max(SMILE.p0[0], SMILE.p1[0]) * big + smileHalf + 2,
    minY: Math.min(SMILE.p0[1], SMILE.c[1]) * big - smileHalf - 2,
    maxY: SMILE.c[1] * big + smileHalf + 2,
  }
  const sparkleBbox = { minX: 716 / 1024 * big, maxX: 804 / 1024 * big, minY: 230 / 1024 * big, maxY: 318 / 1024 * big }

  /** 对角三停渐变 */
  const bgAt = (x, y) => {
    const t = (x + y) / (2 * (big - 1))
    const [s0, s1, s2] = BG_STOPS
    const [a, b, ta, tb] = t < s1.t ? [s0.c, s1.c, s0.t, s1.t] : [s1.c, s2.c, s1.t, s2.t]
    const k = (t - ta) / (tb - ta)
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  }

  for (let y = 0; y < big; y++) {
    for (let x = 0; x < big; x++) {
      const color = bgAt(x, y)
      // 径向光晕
      const gd = Math.hypot(x - glowCx, y - glowCy)
      if (gd < glowR) blend(color, [255, 255, 255], GLOW.a * (1 - gd / glowR))
      // 星星投影（向下偏移）
      if (pointInPolygon(x, y - shadowDy, starPts)) blend(color, STAR_SHADOW.c, STAR_SHADOW.a)
      // 星星主体 + 描边
      if (pointInPolygon(x, y, starPts)) {
        color[0] = STAR_FILL[0]
        color[1] = STAR_FILL[1]
        color[2] = STAR_FILL[2]
      } else if (
        x >= 208 / 1024 * big - strokeHalf &&
        x <= 816 / 1024 * big + strokeHalf &&
        distToPolygon(x, y, starPts) <= strokeHalf
      ) {
        blend(color, STAR_STROKE.c, STAR_STROKE.a)
      }
      // 眼睛
      for (const eye of eyes) {
        if ((x - eye.cx) ** 2 + (y - eye.cy) ** 2 <= eye.r * eye.r) {
          color[0] = EYE_COLOR[0]
          color[1] = EYE_COLOR[1]
          color[2] = EYE_COLOR[2]
        }
      }
      // 微笑（二次贝塞尔，圆头端点由距离自然形成）
      if (
        x >= smileBbox.minX && x <= smileBbox.maxX &&
        y >= smileBbox.minY && y <= smileBbox.maxY
      ) {
        let min = Infinity
        for (let s = 0; s < smilePts.length - 1 && min > smileHalf; s++) {
          const [ax, ay] = smilePts[s]
          const [bx, by] = smilePts[s + 1]
          const d = distToSegment(x, y, ax, ay, bx, by)
          if (d < min) min = d
        }
        if (min <= smileHalf) {
          color[0] = EYE_COLOR[0]
          color[1] = EYE_COLOR[1]
          color[2] = EYE_COLOR[2]
        }
      }
      // 右上小闪光 + 小圆点
      if (
        x >= sparkleBbox.minX && x <= sparkleBbox.maxX &&
        y >= sparkleBbox.minY && y <= sparkleBbox.maxY &&
        pointInPolygon(x, y, sparklePts)
      ) {
        blend(color, SPARKLE.c, SPARKLE.a)
      }
      if ((x - dotCx) ** 2 + (y - dotCy) ** 2 <= dotR * dotR) blend(color, SPARKLE.c, DOT.a)

      const i = (y * big + x) * 4
      px[i] = color[0]
      px[i + 1] = color[1]
      px[i + 2] = color[2]
      px[i + 3] = 255
    }
  }

  // 超采样降采样
  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * big + (x * SS + sx)) * 4
          r += px[i]
          g += px[i + 1]
          b += px[i + 2]
        }
      }
      const n = SS * SS
      const o = (y * size + x) * 4
      out[o] = Math.round(r / n)
      out[o + 1] = Math.round(g / n)
      out[o + 2] = Math.round(b / n)
      out[o + 3] = 255
    }
  }
  return encodePng(size, out)
}

// ---------- 生成与自校验 ----------

mkdirSync(outDir, { recursive: true })

const targets = [
  ['apple-touch-icon.png', 180],
  ['apple-touch-icon-120.png', 120],
  ['apple-touch-icon-167.png', 167],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['maskable-512.png', 512],
]

for (const [name, size] of targets) {
  writeFileSync(join(outDir, name), drawIcon(size))
  console.log(`generated ${name} (${size}×${size})`)
}

// favicon.svg：直接采用方案 B 矢量稿
const faviconSvg = readFileSync(join(__dirname, '..', 'Requirements', 'starwish-icon-B.svg'), 'utf8')
writeFileSync(join(__dirname, '..', 'public', 'favicon.svg'), faviconSvg)
console.log('generated favicon.svg (from starwish-icon-B.svg)')

// 自校验：回读 512 图标并采样关键像素
const { size, rgba } = decodePng(readFileSync(join(outDir, 'icon-512.png')))
const sample = (x, y) => {
  const i = (y * size + x) * 4
  return [rgba[i], rgba[i + 1], rgba[i + 2]]
}
const near = (got, want, tol = 16) =>
  got.every((v, idx) => Math.abs(v - want[idx]) <= tol)

const checks = [
  ['左上背景 ≈ #FFAE86', sample(10, 10), [0xff, 0xae, 0x86]],
  ['右下背景 ≈ #FF7A59', sample(size - 12, size - 12), [0xff, 0x7a, 0x59]],
  ['星星主体 ≈ #FFF9E8', sample(Math.round(512 / 1024 * size), Math.round(500 / 1024 * size)), [0xff, 0xf9, 0xe8]],
  ['左眼 ≈ #7A4636', sample(Math.round(430 / 1024 * size), Math.round(500 / 1024 * size)), [0x7a, 0x46, 0x36]],
  ['闪光 ≈ #FFF1C9(叠加)', sample(Math.round(772 / 1024 * size), Math.round(274 / 1024 * size)), [0xff, 0xf1, 0xc9], 24],
]

let failed = 0
for (const [label, got, want, tol] of checks) {
  const ok = near(got, want, tol)
  if (!ok) failed++
  console.log(`${ok ? '✅' : '❌'} ${label}: rgb(${got.join(',')})`)
}
if (failed > 0) {
  console.error(`图标自校验失败 ${failed} 项`)
  process.exit(1)
}
console.log('done')
