import { deflateSync, inflateSync } from 'node:zlib'

const FONT = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
}

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4)
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

export function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1)
    raw[row] = 0
    rgba.copy(raw, row + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function fill(rgba, width, height, color) {
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = color[0]
    rgba[i * 4 + 1] = color[1]
    rgba[i * 4 + 2] = color[2]
    rgba[i * 4 + 3] = 255
  }
}

function drawText(rgba, width, height, text, color, scale, y) {
  const glyphs = [...text.toUpperCase()].map((ch) => FONT[ch] ?? FONT['-'])
  const glyphW = 6 * scale
  const total = glyphs.length * glyphW - scale
  let x = Math.max(4, Math.floor((width - total) / 2))
  for (const glyph of glyphs) {
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] !== '1') continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = x + gx * scale + sx
            const py = y + gy * scale + sy
            if (px < 0 || py < 0 || px >= width || py >= height) continue
            const i = (py * width + px) * 4
            rgba[i] = color[0]
            rgba[i + 1] = color[1]
            rgba[i + 2] = color[2]
          }
        }
      }
    }
    x += glyphW
  }
}

function px(rgba, width, height, x, y, color) {
  if (x < 0 || y < 0 || x >= width || y >= height) return
  const i = (y * width + x) * 4
  rgba[i] = color[0]
  rgba[i + 1] = color[1]
  rgba[i + 2] = color[2]
  rgba[i + 3] = 255
}

function disc(rgba, width, height, cx, cy, r, color) {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) px(rgba, width, height, cx + x, cy + y, color)
    }
  }
}

function ring(rgba, width, height, cx, cy, r, color, t = 4) {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = x * x + y * y
      if (d <= r * r && d >= (r - t) * (r - t)) px(rgba, width, height, cx + x, cy + y, color)
    }
  }
}

function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

export function decodePng(buf) {
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not png')
  let offset = 8
  let width = 0
  let height = 0
  const idat = []
  while (offset + 8 <= buf.length) {
    const size = buf.readUInt32BE(offset)
    const type = buf.subarray(offset + 4, offset + 8).toString()
    const data = buf.subarray(offset + 8, offset + 8 + size)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error('png must be 8-bit rgba')
    } else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    offset += 12 + size
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * 4
  const rgba = Buffer.alloc(stride * height)
  let src = 0
  for (let y = 0; y < height; y++) {
    const filter = raw[src++]
    const row = y * stride
    const prev = (y - 1) * stride
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? rgba[row + x - 4] : 0
      const up = y > 0 ? rgba[prev + x] : 0
      const upLeft = y > 0 && x >= 4 ? rgba[prev + x - 4] : 0
      const v = raw[src++]
      if (filter === 0) rgba[row + x] = v
      else if (filter === 1) rgba[row + x] = (v + left) & 255
      else if (filter === 2) rgba[row + x] = (v + up) & 255
      else if (filter === 3) rgba[row + x] = (v + Math.floor((left + up) / 2)) & 255
      else if (filter === 4) rgba[row + x] = (v + paeth(left, up, upLeft)) & 255
      else throw new Error(`png filter ${filter}`)
    }
  }
  return { width, height, rgba }
}

function blit(dst, dw, dh, src, sw, sh, dx, dy, size) {
  for (let y = 0; y < size; y++) {
    const sy = Math.min(sh - 1, Math.floor((y * sh) / size))
    for (let x = 0; x < size; x++) {
      const sx = Math.min(sw - 1, Math.floor((x * sw) / size))
      const si = (sy * sw + sx) * 4
      const a = src[si + 3] / 255
      if (a <= 0) continue
      const px = dx + x
      const py = dy + y
      if (px < 0 || py < 0 || px >= dw || py >= dh) continue
      const di = (py * dw + px) * 4
      dst[di] = Math.round(src[si] * a + dst[di] * (1 - a))
      dst[di + 1] = Math.round(src[si + 1] * a + dst[di + 1] * (1 - a))
      dst[di + 2] = Math.round(src[si + 2] * a + dst[di + 2] * (1 - a))
      dst[di + 3] = 255
    }
  }
}

function drawMuteBadge(rgba, width, height) {
  const cx = width - 36
  const cy = 36
  disc(rgba, width, height, cx, cy, 22, [170, 28, 28])
  ring(rgba, width, height, cx, cy, 16, [255, 255, 255], 3)
  for (let i = -12; i <= 12; i++) {
    px(rgba, width, height, cx + i, cy + i, [255, 255, 255])
    px(rgba, width, height, cx + i, cy + i + 1, [255, 255, 255])
  }
}

function drawMic(rgba, width, height) {
  const cx = Math.floor(width / 2)
  const cy = Math.floor(height * 0.36)
  const white = [245, 245, 245]
  for (let y = -28; y <= 18; y++) {
    for (let x = -14; x <= 14; x++) {
      if (x * x + Math.max(0, Math.abs(y) - 12) ** 2 <= 14 * 14) px(rgba, width, height, cx + x, cy + y, white)
    }
  }
  for (let a = 20; a <= 160; a++) {
    const rad = (a * Math.PI) / 180
    const x = Math.round(cx + Math.cos(rad) * 26)
    const y = Math.round(cy + 8 + Math.sin(rad) * 22)
    px(rgba, width, height, x, y, white)
    px(rgba, width, height, x, y + 1, white)
  }
  for (let y = 0; y < 16; y++) px(rgba, width, height, cx, cy + 30 + y, white)
  for (let x = -16; x <= 16; x++) {
    px(rgba, width, height, cx + x, cy + 46, white)
    px(rgba, width, height, cx + x, cy + 47, white)
  }
}

export function renderKey({
  width = 196,
  height = 196,
  title,
  subtitle = '',
  bg,
  fg = [255, 255, 255],
  logo = '',
  icon = null,
  muted = false,
}) {
  const rgba = Buffer.alloc(width * height * 4)
  fill(rgba, width, height, bg)
  if (icon) {
    const size = Math.min(118, width - 36, height - 58)
    blit(rgba, width, height, icon.rgba, icon.width, icon.height, Math.floor((width - size) / 2), 16, size)
  } else if (logo === 'mic') drawMic(rgba, width, height)
  if (muted) drawMuteBadge(rgba, width, height)
  const scale = title.length > 8 ? 3 : 4
  const labeled = Boolean(icon || logo)
  drawText(rgba, width, height, title, fg, scale, labeled ? Math.floor(height * 0.74) : Math.floor(height * 0.38))
  if (subtitle && !labeled) drawText(rgba, width, height, subtitle, fg, 2, Math.floor(height * 0.68))
  return encodePng(width, height, rgba)
}
