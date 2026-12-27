import assert from 'node:assert/strict'
import test from 'node:test'
import {
  decodeReport,
  encodeReport,
  encryptBlock,
  handshake,
  handshakeOk,
  lightBrightness,
  lightMode,
  parseKeyEvent,
  parseLightReply,
} from '../src/au05-protocol.js'
import {
  Command,
  buildChunkedPackets,
  buildSimplePacket,
  encodeSmallWindow,
  isPayloadSafe,
  parseIncoming,
} from '../src/d200-protocol.js'
import { defaultKeys, normalizeConfig, parseKey, targetsFromKeys } from '../src/config.js'
import { decodePng, renderKey } from '../src/png.js'
import { loadIcon } from '../src/icons.js'
import { buildButtonZip } from '../src/zip.js'

test('AU05 TEA zero block matches captured padding', () => {
  assert.deepEqual(encryptBlock([0, 0, 0, 0, 0, 0, 0, 0]), [0x38, 0x90, 0xc4, 0x99, 0xa3, 0x60, 0xaa, 0xad])
})

test('AU05 report roundtrip', () => {
  const msg = [0x06, 0x01, 0x23, 0x00, 0x01]
  const report = encodeReport(msg)
  assert.equal(report.length, 64)
  assert.equal(report[0], 0x55)
  assert.deepEqual(decodeReport(report).slice(0, msg.length), msg)
  assert.deepEqual(decodeReport(report.subarray(1)).slice(0, msg.length), msg)
})

test('AU05 handshake accepts captured reply', () => {
  const nonce = 0x3f7a4c9e
  assert.deepEqual(handshake(nonce), [0x06, 0x02, 0x05, 0x01, 0x0e, 0x9e, 0x4c, 0x7a, 0x3f])
  const reply = [0x06, 0x02, 0x05, 0x11, 0x01, 0xf3, 0xf3, 0x42, 0xfe]
  assert.equal(handshakeOk(reply, nonce), true)
  assert.equal(handshakeOk(reply, nonce ^ 1), false)
})

test('AU05 light commands match the Studio field layout', () => {
  assert.deepEqual(lightMode(2), [0x01, 0x0b, 0x88, 0x04, 0x01, 0x00, 0x02])
  assert.deepEqual(lightBrightness(12), [0x01, 0x0b, 0x88, 0x04, 0x02, 0x00, 0x00, 12])
  assert.deepEqual(parseLightReply([0x81, 0x0b, 0x88, 0x11, 0x00, 0x00, 0x02, 0x07]), {
    mode: 2,
    brightness: 7,
    alwaysOn: [0, 0, 0, 0],
  })
})

test('AU05 mic press decodes', () => {
  const plain = [0x8b, 0x10, 0x6f, 0x01, 0x00]
  assert.deepEqual(parseKeyEvent(plain), { index: 0, name: 'mic', down: true })
})

test('D200 brightness packet header', () => {
  const packet = buildSimplePacket(Command.SET_BRIGHTNESS, Buffer.from('80'))
  assert.equal(packet.length, 1024)
  assert.equal(packet[0], 0x7c)
  assert.equal(packet.readUInt16BE(2), 0x000a)
  assert.equal(packet.readUInt32LE(4), 2)
})

test('D200 small window clock payload', () => {
  assert.equal(encodeSmallWindow({ mode: 1, time: '20:03:00' }).toString(), '1|0|0|20:03:00|0|24H|')
})

test('D200 button press parse', () => {
  const packet = Buffer.alloc(1024)
  packet[0] = 0x7c
  packet[1] = 0x7c
  packet.writeUInt16BE(0x0101, 2)
  packet.writeUInt32LE(4, 4)
  packet[8] = 0
  packet[9] = 10
  packet[10] = 1
  packet[11] = 1
  const parsed = parseIncoming(packet)
  assert.equal(parsed.kind, 'input')
  assert.equal(parsed.event.index, 10)
  assert.equal(parsed.event.action, 'press')
  const withId = Buffer.concat([Buffer.from([0]), packet])
  assert.equal(parseIncoming(withId).event.index, 10)
})

test('D200 zip is chunk-safe and png renders', async () => {
  const icon = loadIcon('cursor')
  assert.equal(icon.width, 128)
  const png = renderKey({ title: 'CURSOR', logo: 'cursor', icon, bg: [20, 110, 70] })
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(decodePng(png).width, 196)
  const zip = await buildButtonZip([{ col: 0, row: 0, png }], png)
  assert.equal(isPayloadSafe(zip), true)
  const packets = buildChunkedPackets(Command.SET_BUTTONS, zip)
  assert.equal(packets[0].length, 1024)
  assert.ok(packets.length >= 1)
})

test('legacy config keeps default apps and builds a 13-key layout', () => {
  const defaults = {
    brightness: 80,
    targets: [
      { id: 'cursor', label: 'CURSOR', app: 'Cursor', logo: 'cursor' },
      { id: 'chatgpt', label: 'CHATGPT', app: 'ChatGPT', logo: 'chatgpt' },
    ],
  }
  const config = normalizeConfig(defaults, {
    targets: [{ id: 'cursor', app: 'Cursor' }],
  })
  assert.equal(config.targets[0].app, 'Cursor')
  assert.equal(config.targets[1].id, 'chatgpt')
  assert.equal(config.sounds, true)
  assert.equal(config.keys.length, 13)
  assert.equal(parseKey(config.keys[0]).id, 'cursor')
  const swapped = [...config.keys]
  ;[swapped[0], swapped[1]] = [swapped[1], swapped[0]]
  assert.equal(targetsFromKeys(swapped, config.targets)[0].id, 'chatgpt')
  assert.deepEqual(defaultKeys(config.targets).slice(0, 2), ['target:cursor', 'target:chatgpt'])
})
