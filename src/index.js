import { readFileSync, existsSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import HID from 'node-hid'
import {
  AU05_PRODUCT_ID,
  AU05_USAGE_PAGE,
  AU05_VENDOR_ID,
  HEARTBEAT,
  decodeReport,
  encodeReport,
  handshake,
  handshakeOk,
  hooks,
  isHeartbeat,
  micEnable,
  parseKeyEvent,
} from './au05-protocol.js'
import {
  Command,
  D200_PRODUCT_ID,
  D200_VENDOR_ID,
  LCD_SLOTS,
  PACKET_SIZE,
  buildChunkedPackets,
  buildSimplePacket,
  encodeBrightness,
  parseIncoming,
  slotFromIndex,
} from './d200-protocol.js'
import { loadIcon } from './icons.js'
import { KEY, openApp, sendChords, sendKey, setSystemInputMuted, waitForApp } from './mac.js'
import { renderKey } from './png.js'
import { buildButtonZip } from './zip.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CONFIG_PATH = join(homedir(), '.ulanzi-desk.json')

function loadConfig() {
  const defaults = JSON.parse(readFileSync(join(ROOT, 'config.example.json'), 'utf8'))
  if (!existsSync(CONFIG_PATH)) copyFileSync(join(ROOT, 'config.example.json'), CONFIG_PATH)
  const current = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
  const byId = new Map((current.targets ?? []).map((item) => [item.id, item]))
  current.targets = defaults.targets.map((item) => ({
    ...item,
    app: byId.get(item.id)?.app ?? item.app,
  }))
  return current
}

function listDevices() {
  for (const d of HID.devices()) {
    const tag =
      d.vendorId === D200_VENDOR_ID && d.productId === D200_PRODUCT_ID
        ? 'D200'
        : d.vendorId === AU05_VENDOR_ID && d.productId === AU05_PRODUCT_ID
          ? 'AU05'
          : ''
    if (!tag) continue
    console.log(
      `${tag} iface=${d.interface} usagePage=0x${(d.usagePage ?? 0).toString(16)} path=${d.path} product=${d.product ?? ''}`,
    )
  }
}

function openD200() {
  const match = HID.devices().find(
    (d) => d.vendorId === D200_VENDOR_ID && d.productId === D200_PRODUCT_ID && (d.interface === 0 || d.interface === -1),
  )
  if (!match?.path) return null
  return new HID.HID(match.path)
}

function openAu05() {
  const match = HID.devices().find(
    (d) =>
      d.vendorId === AU05_VENDOR_ID &&
      d.productId === AU05_PRODUCT_ID &&
      d.usagePage === AU05_USAGE_PAGE,
  )
  if (!match?.path) return null
  return new HID.HID(match.path)
}

function writeD200(dev, packet) {
  const out = Buffer.alloc(PACKET_SIZE + 1)
  packet.copy(out, 1)
  dev.write([...out])
}

class Desk {
  constructor(config) {
    this.config = config
    this.targets = config.targets ?? []
    this.selected = 0
    this.muted = false
    this.listening = false
    this.d200 = null
    this.au05 = null
    this.nonce = 0
    this.au05Authed = false
    this.writeChain = Promise.resolve()
    this.au05Timer = null
    this.d200Timer = null
  }

  dropAu05() {
    try {
      this.au05?.close()
    } catch {}
    this.au05 = null
    this.au05Authed = false
  }

  current() {
    return this.targets[this.selected] ?? { id: 'none', label: 'NONE', app: '', kind: 'app' }
  }

  queue(fn) {
    this.writeChain = this.writeChain.then(fn).catch((err) => console.error(err))
    return this.writeChain
  }

  async paint() {
    if (!this.d200) return
    const target = this.current()
    const buttons = LCD_SLOTS.map((slot, index) => {
      if (slot.col === 3 && slot.row === 2) return { ...slot }
      if (index < this.targets.length) {
        const item = this.targets[index]
        const active = index === this.selected
        return {
          ...slot,
          png: renderKey({
            title: item.label,
            logo: item.logo,
            icon: loadIcon(item.logo),
            bg: active ? [20, 110, 70] : item.color ?? [28, 28, 32],
          }),
        }
      }
      if (index === 10) {
        return {
          ...slot,
          png: renderKey({
            title: this.muted ? 'MUTED' : 'LIVE',
            logo: 'mic',
            bg: this.muted ? [140, 28, 28] : [20, 90, 50],
          }),
        }
      }
      if (index === 11) {
        return { ...slot, png: renderKey({ title: 'FOCUS', subtitle: target.label, bg: [32, 48, 88] }) }
      }
      if (index === 12) {
        return { ...slot, png: renderKey({ title: 'NEXT', subtitle: 'TARGET', bg: [48, 40, 24] }) }
      }
      return { ...slot, png: renderKey({ title: '', bg: [16, 16, 18] }) }
    })
    const wide = renderKey({
      width: 458,
      height: 196,
      title: this.muted ? 'MUTED' : 'LIVE',
      subtitle: this.listening ? `TALK ${target.label}` : target.label,
      bg: this.muted ? [90, 18, 18] : [16, 42, 32],
    })
    const zip = await buildButtonZip(buttons, wide)
    for (const packet of buildChunkedPackets(Command.SET_BUTTONS, zip)) writeD200(this.d200, packet)
  }

  async setMuted(muted) {
    this.muted = muted
    if (this.au05) {
      try {
        this.au05.write([...encodeReport(micEnable(!muted))])
      } catch (err) {
        console.error('AU05 mic enable failed', err)
      }
    }
    await setSystemInputMuted(muted)
    const target = this.current()
    console.log(`${muted ? 'MUTE' : 'LIVE'} -> ${target.label} (${target.app})`)
    await this.paint()
  }

  async select(index, launch) {
    if (!this.targets.length) return
    this.selected = ((index % this.targets.length) + this.targets.length) % this.targets.length
    const target = this.current()
    console.log(`target ${target.label}`)
    if (launch && target.app) await openApp(target.app)
    await this.paint()
  }

  async onD200(event) {
    if (event.action !== 'press') return
    const slot = slotFromIndex(event.index)
    if (!slot) return
    const index = event.index
    if (index < this.targets.length) {
      await this.select(index, true)
      return
    }
    if (index === 10) await this.setMuted(!this.muted)
    if (index === 11 && this.current().app) await openApp(this.current().app)
    if (index === 12) await this.select(this.selected + 1, true)
  }

  async talk() {
    const target = this.current()
    if (this.muted) await this.setMuted(false)
    else {
      await setSystemInputMuted(false)
      if (this.au05) {
        try {
          this.au05.write([...encodeReport(micEnable(true))])
        } catch (err) {
          console.error('AU05 mic enable failed', err)
        }
      }
    }
    if (target.app && !(await waitForApp(target.app, 250))) {
      await openApp(target.app)
      await waitForApp(target.app)
    }
    await sendChords(target.voice ?? [])
    this.listening = !this.listening
    console.log(`${this.listening ? 'TALK' : 'STOP'} -> ${target.label}`)
    await this.paint()
  }

  async focusTarget() {
    const target = this.current()
    if (target.app && !(await waitForApp(target.app, 250))) {
      await openApp(target.app)
      await waitForApp(target.app)
    }
    return target
  }

  async sendVoice() {
    const target = await this.focusTarget()
    if (this.listening) {
      await sendChords(target.voice ?? [])
      await new Promise((resolve) => setTimeout(resolve, 2200))
      this.listening = false
    }
    await sendKey(KEY.return)
    console.log(`SEND -> ${target.label}`)
    await this.paint()
  }

  async cancelVoice() {
    const target = await this.focusTarget()
    await sendKey(KEY.escape)
    this.listening = false
    console.log(`CANCEL -> ${target.label}`)
    await this.paint()
  }

  async onAu05(name, down) {
    if (!down) return
    if (name === 'mic') await this.talk()
    if (name === 'check') await this.sendVoice()
    if (name === 'cancel') await this.cancelVoice()
    if (name === 'knob') await this.select(this.selected, true)
    if (name === 'right') await this.select(this.selected + 1, false)
    if (name === 'left') await this.select(this.selected - 1, false)
  }

  startD200(quiet = false) {
    if (this.d200) return
    this.d200 = openD200()
    if (!this.d200) {
      if (!quiet) console.log('D200 not found')
      return
    }
    console.log('D200 open')
    this.d200.on('data', (data) => {
      const parsed = parseIncoming(data)
      if (parsed?.kind === 'input') this.queue(() => this.onD200(parsed.event))
    })
    this.d200.on('error', (err) => {
      console.error('D200', err)
      try {
        this.d200?.close()
      } catch {}
      this.d200 = null
    })
    writeD200(this.d200, buildSimplePacket(Command.SET_BRIGHTNESS, encodeBrightness(this.config.brightness ?? 80)))
    this.queue(() => this.paint())
    if (!this.d200Timer) {
      this.d200Timer = setInterval(() => {
        if (!this.d200) return
        try {
          writeD200(this.d200, buildSimplePacket(Command.SET_BRIGHTNESS, encodeBrightness(this.config.brightness ?? 80)))
        } catch (err) {
          console.error('D200 keepalive', err)
          try {
            this.d200?.close()
          } catch {}
          this.d200 = null
        }
      }, 5000)
    }
  }

  startAu05(quiet = false) {
    if (this.au05) return
    this.au05 = openAu05()
    if (!this.au05) {
      if (!quiet) console.log('AU05 not found')
      return
    }
    console.log('AU05 open')
    this.au05Authed = false
    this.nonce = (Math.random() * 0xffffffff) >>> 0
    this.au05.on('data', (data) => {
      const plain = decodeReport(data)
      if (!plain) return
      if (handshakeOk(plain, this.nonce)) {
        this.au05Authed = true
        this.au05.write([...encodeReport(hooks(true))])
        console.log('AU05 session ready')
        return
      }
      if (isHeartbeat(plain)) return
      const key = parseKeyEvent(plain)
      if (key) this.queue(() => this.onAu05(key.name, key.down))
    })
    this.au05.on('error', (err) => {
      console.error('AU05', err)
      this.dropAu05()
    })
    const beat = () => {
      if (!this.au05) return
      try {
        if (!this.au05Authed) this.au05.write([...encodeReport(handshake(this.nonce))])
        this.au05.write([...encodeReport(HEARTBEAT)])
      } catch (err) {
        console.error('AU05 heartbeat', err)
        this.dropAu05()
      }
    }
    beat()
    if (!this.au05Timer) this.au05Timer = setInterval(beat, 1000)
  }

  stop() {
    try {
      if (this.au05) this.au05.write([...encodeReport(hooks(false))])
    } catch {}
    try {
      this.d200?.close()
    } catch {}
    try {
      this.au05?.close()
    } catch {}
  }
}

if (process.argv.includes('--devices')) {
  listDevices()
  process.exit(0)
}

const desk = new Desk(loadConfig())
desk.startD200()
desk.startAu05()
setInterval(() => {
  if (!desk.d200) desk.startD200(true)
  if (!desk.au05) desk.startAu05(true)
}, 2000)
console.log(`config ${CONFIG_PATH}`)
console.log('quit Ulanzi Studio first. Ctrl+C to stop.')
process.on('SIGINT', () => {
  desk.stop()
  process.exit(0)
})
