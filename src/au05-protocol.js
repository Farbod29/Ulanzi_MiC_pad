/** AU05 vendor HID. VID FFF1 PID 00DD, usage page FFFC, report 0x55, TEA-ECB. */

export const AU05_VENDOR_ID = 0xfff1
export const AU05_PRODUCT_ID = 0x00dd
export const AU05_USAGE_PAGE = 0xfffc
export const REPORT_ID = 0x55
export const REPORT_LENGTH = 64

const KEY = [0xcaa5baca, 0xbc2a8a6d, 0xca5a9eba, 0x9bb88bca]
const DELTA = 0x9e3779b9
const PRIVATE_KEY = [
  0x20141107, 0xc138bf6d, 0xa8ab23c7, 0x73165329, 0x30629139, 0xd9f4e04c, 0xec8c35bf, 0x64101856,
  0x47201988, 0x98211053, 0xf0d4eca9, 0x82991136, 0x09153583, 0x16141925, 0xbf8a7ced, 0x54557049,
]

export const CONTROLS = ['mic', 'check', 'cancel', 'knob', 'right', 'left']
const EVENT_IDS = [0x6f, 0x70, 0x71, 0x6e, 0x72, 0x73]

function word(bytes, i) {
  return (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0
}

function putWord(w) {
  return [w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff, (w >>> 24) & 0xff]
}

export function encryptBlock(block) {
  let v0 = word(block, 0)
  let v1 = word(block, 4)
  let sum = 0
  for (let i = 0; i < 32; i++) {
    sum = (sum + DELTA) >>> 0
    v0 = (v0 + ((((v1 << 4) + KEY[0]) ^ (v1 + sum) ^ ((v1 >>> 5) + KEY[1])) >>> 0)) >>> 0
    v1 = (v1 + ((((v0 << 4) + KEY[2]) ^ (v0 + sum) ^ ((v0 >>> 5) + KEY[3])) >>> 0)) >>> 0
  }
  return [...putWord(v0), ...putWord(v1)]
}

export function decryptBlock(block) {
  let v0 = word(block, 0)
  let v1 = word(block, 4)
  let sum = Math.imul(DELTA, 32) >>> 0
  for (let i = 0; i < 32; i++) {
    v1 = (v1 - ((((v0 << 4) + KEY[2]) ^ (v0 + sum) ^ ((v0 >>> 5) + KEY[3])) >>> 0)) >>> 0
    v0 = (v0 - ((((v1 << 4) + KEY[0]) ^ (v1 + sum) ^ ((v1 >>> 5) + KEY[1])) >>> 0)) >>> 0
    sum = (sum - DELTA) >>> 0
  }
  return [...putWord(v0), ...putWord(v1)]
}

export function encodeReport(message) {
  if (message.length > 56) throw new Error('AU05 message longer than 56 bytes')
  const plain = [...message, ...Array(64 - message.length).fill(0)]
  const cipher = []
  for (let i = 0; i < 64; i += 8) cipher.push(...encryptBlock(plain.slice(i, i + 8)))
  return Buffer.from([REPORT_ID, ...cipher.slice(0, 63)])
}

export function decodeReport(report) {
  let bytes = Buffer.isBuffer(report) ? [...report] : [...report]
  if (bytes.length === 63) bytes = [REPORT_ID, ...bytes]
  if (bytes.length < 64 || bytes[0] !== REPORT_ID) return null
  const plain = []
  for (let i = 1; i < 57; i += 8) plain.push(...decryptBlock(bytes.slice(i, i + 8)))
  return plain
}

export function handshake(nonce) {
  const n = nonce >>> 0
  return [0x06, 0x02, 0x05, 0x01, n & 0x0f, n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]
}

export function handshakeOk(plain, nonce) {
  if (!plain || plain[0] !== 0x06 || plain[1] !== 0x02 || plain[2] !== 0x05 || plain[3] !== 0x11) return false
  const i = plain[4]
  if (i > 15) return false
  const x = (plain[5] | (plain[6] << 8) | (plain[7] << 16) | (plain[8] << 24)) >>> 0
  return ((x ^ PRIVATE_KEY[i]) >>> 0) === (nonce >>> 0)
}

export const HEARTBEAT = [0x06, 0x01, 0x23, 0x00, 0x01]
export function hooks(enabled) {
  return [0x01, 0x0b, 0x89, 0x04, enabled ? 1 : 0]
}
export function micEnable(enabled) {
  return [0x01, 0x01, 0x2a, 0x00, enabled ? 1 : 0]
}
export const LIGHT_MODE_WORKING = 1
export const LIGHT_MODE_ALL_ON = 2
export const LIGHT_MODE_OFF = 3
export const LIGHT_BRIGHTNESS_MAX = 20

export function lightQuery() {
  return [0x01, 0x0b, 0x88, 0x01]
}
export function lightMode(mode) {
  return [0x01, 0x0b, 0x88, 0x04, 0x01, 0x00, mode]
}
export function lightBrightness(level) {
  const clamped = Math.max(0, Math.min(LIGHT_BRIGHTNESS_MAX, Math.round(level)))
  return [0x01, 0x0b, 0x88, 0x04, 0x02, 0x00, 0x00, clamped]
}
function lightLedField(selector, led, offset, value) {
  const body = Array(offset + 5 * led + 1).fill(0)
  body[0] = 0x01
  body[1] = 0x0b
  body[2] = 0x88
  body[3] = 0x04
  body[4] = selector
  body[5] = led
  body[offset + 5 * led] = value
  return body
}
export function lightWorkType(led, type) {
  return lightLedField(0x04, led, 8, type)
}
export function lightWorkTime(led, time) {
  return lightLedField(0x08, led, 9, time)
}
export function lightAlwaysOn(led, level) {
  return lightLedField(0x40, led, 12, Math.max(0, Math.min(LIGHT_BRIGHTNESS_MAX, Math.round(level))))
}
export function lightCommit() {
  return [0x01, 0x0b, 0x89, 0x04]
}
export function parseLightReply(plain) {
  if (!plain || plain[0] !== 0x81 || plain[1] !== 0x0b || plain[2] !== 0x88 || plain[3] !== 0x11) return null
  return {
    mode: plain[6],
    brightness: plain[7],
    alwaysOn: [0, 1, 2, 3].map((led) => plain[12 + 5 * led] ?? 0),
  }
}

export function parseKeyEvent(plain) {
  if (!plain || plain[0] !== 0x8b || plain[1] !== 0x10) return null
  const index = plain[4]
  if (index > 5 || plain[3] > 1) return null
  if (plain[2] !== EVENT_IDS[index]) return null
  return { index, name: CONTROLS[index], down: plain[3] === 1 }
}

export function isHeartbeat(plain) {
  return Boolean(plain && plain[0] === 0x06 && plain[1] === 0x01 && plain[2] === 0x23)
}
