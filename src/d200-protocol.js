/** D200 HID framing. USB 2207:0019, interface 0, 1024-byte reports. */

export const D200_VENDOR_ID = 0x2207
export const D200_PRODUCT_ID = 0x0019
export const PACKET_SIZE = 1024
export const HEADER_SIZE = 8
export const FIRST_CHUNK_DATA = PACKET_SIZE - HEADER_SIZE

export const Command = {
  SET_BUTTONS: 0x0001,
  SET_SMALL_WINDOW: 0x0006,
  SET_BRIGHTNESS: 0x000a,
  PARTIAL_BUTTONS: 0x000d,
  IN_BUTTON: 0x0101,
  IN_ACK: 0x010b,
  IN_INFO: 0x0303,
}

export const LCD_SLOTS = [
  { col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }, { col: 3, row: 0 }, { col: 4, row: 0 },
  { col: 0, row: 1 }, { col: 1, row: 1 }, { col: 2, row: 1 }, { col: 3, row: 1 }, { col: 4, row: 1 },
  { col: 0, row: 2 }, { col: 1, row: 2 }, { col: 2, row: 2 }, { col: 3, row: 2 },
]

export function slotFromIndex(index) {
  return LCD_SLOTS[index] ?? null
}

export function buildFramedPacket(command, length, data) {
  if (data.length > FIRST_CHUNK_DATA) {
    throw new Error(`framed payload too large: ${data.length}`)
  }
  const buf = Buffer.alloc(PACKET_SIZE)
  buf[0] = 0x7c
  buf[1] = 0x7c
  buf.writeUInt16BE(command, 2)
  buf.writeUInt32LE(length, 4)
  data.copy(buf, HEADER_SIZE)
  return buf
}

export function buildSimplePacket(command, payload) {
  return buildFramedPacket(command, payload.length, payload)
}

export function buildChunkedPackets(command, payload) {
  const packets = [buildFramedPacket(command, payload.length, payload.subarray(0, FIRST_CHUNK_DATA))]
  for (let offset = FIRST_CHUNK_DATA; offset < payload.length; offset += PACKET_SIZE) {
    const chunk = payload.subarray(offset, offset + PACKET_SIZE)
    if (chunk.length === PACKET_SIZE) packets.push(Buffer.from(chunk))
    else {
      const padded = Buffer.alloc(PACKET_SIZE)
      chunk.copy(padded)
      packets.push(padded)
    }
  }
  return packets
}

export function isPayloadSafe(payload) {
  for (let i = FIRST_CHUNK_DATA; i < payload.length; i += PACKET_SIZE) {
    const b = payload[i]
    if (b === 0x00 || b === 0x7c) return false
  }
  return true
}

export function parseIncoming(report) {
  if (report.length >= HEADER_SIZE + 1 && report[0] === 0x00 && report[1] === 0x7c && report[2] === 0x7c) {
    report = report.subarray(1)
  }
  if (report.length < HEADER_SIZE || report[0] !== 0x7c || report[1] !== 0x7c) return null
  const command = report.readUInt16BE(2)
  const length = report.readUInt32LE(4)
  const data = report.subarray(HEADER_SIZE, HEADER_SIZE + length)
  if (command === Command.IN_ACK) return { kind: 'ack' }
  if (command === Command.IN_BUTTON) {
    if (data.length < 4) return null
    let action = 'release'
    if (data[3] === 0x01) action = 'press'
    else if (data[3] === 0x02) action = 'left'
    else if (data[3] === 0x03) action = 'right'
    return {
      kind: 'input',
      event: {
        state: data[0],
        index: data[1],
        type: data[2] === 0x02 ? 'encoder' : 'button',
        action,
      },
    }
  }
  if (command === Command.IN_INFO) {
    const nul = data.indexOf(0)
    return { kind: 'info', info: data.subarray(0, nul >= 0 ? nul : data.length).toString('ascii') }
  }
  return null
}

export function encodeBrightness(percent) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))
  return Buffer.from(String(clamped), 'utf8')
}

export function encodeSmallWindow({ mode = 1, time = '00:00:00', cpu = 0, mem = 0, gpu = 0, label = '' } = {}) {
  return Buffer.from(`${mode}|${cpu}|${mem}|${time}|${gpu}|24H|${label}`, 'utf8')
}
