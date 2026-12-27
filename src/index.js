import { spawn } from 'node:child_process'
import { readFileSync, existsSync, copyFileSync, unlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import HID from 'node-hid'
import {
  AU05_PRODUCT_ID,
  AU05_USAGE_PAGE,
  AU05_VENDOR_ID,
  HEARTBEAT,
  LIGHT_BRIGHTNESS_MAX,
  LIGHT_MODE_OFF,
  LIGHT_MODE_WORKING,
  decodeReport,
  encodeReport,
  handshake,
  handshakeOk,
  hooks,
  isHeartbeat,
  lightAlwaysOn,
  lightBrightness,
  lightCommit,
  lightMode,
  lightQuery,
  lightWorkTime,
  lightWorkType,
  micEnable,
  parseKeyEvent,
  parseLightReply,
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
import {
  KEY,
  appMatches,
  bundleIdForApp,
  frontmostApp,
  openApp,
  sendChords,
  sendKey,
  setAppSpeakerMuted,
  setSystemInputMuted,
  waitForApp,
} from './mac.js'
import { renderKey } from './png.js'
import { buildButtonZip, buildPartialZip } from './zip.js'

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
    this.appMuted = new Set()
    this.listening = false
    this.d200 = null
    this.au05 = null
    this.nonce = 0
    this.au05Authed = false
    this.writeChain = Promise.resolve()
    this.au05Timer = null
    this.d200Timer = null
    this.lightTimer = null
    this.knobDelta = 0
    this.knobTimer = null
    this.painted = false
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

  keyPng(index) {
    const slot = LCD_SLOTS[index]
    const target = this.current()
    if (!slot || (slot.col === 3 && slot.row === 2)) return { ...slot }
    if (index < this.targets.length) {
      const item = this.targets[index]
      const active = index === this.selected
      const muted = this.appMuted.has(item.id)
      return {
        ...slot,
        png: renderKey({
          title: muted ? 'MUTED' : item.label,
          logo: item.logo,
          icon: loadIcon(item.logo),
          muted,
          bg: muted ? [90, 22, 22] : active ? [20, 110, 70] : item.color ?? [28, 28, 32],
        }),
      }
    }
    if (index === 8) {
      return { ...slot, png: renderKey({ title: 'APP', subtitle: 'MUTE', bg: [72, 28, 28] }) }
    }
    if (index === 9) {
      return { ...slot, png: renderKey({ title: 'COPY', subtitle: 'CMD C', bg: [28, 56, 88] }) }
    }
    if (index === 10) {
      return {
        ...slot,
        png: renderKey({
          title: this.muted ? 'MUTED' : 'MASTER',
          logo: 'mic',
          bg: this.muted ? [140, 28, 28] : [20, 90, 50],
        }),
      }
    }
    if (index === 11) {
      return { ...slot, png: renderKey({ title: 'FOCUS', subtitle: target.label, bg: [32, 48, 88] }) }
    }
    if (index === 12) {
      return { ...slot, png: renderKey({ title: 'PASTE', subtitle: 'CMD V', bg: [28, 72, 56] }) }
    }
    return { ...slot, png: renderKey({ title: '', bg: [16, 16, 18] }) }
  }

  widePng() {
    const target = this.current()
    return renderKey({
      width: 458,
      height: 196,
      title: this.muted ? 'MUTED' : 'LIVE',
      subtitle: this.listening ? `TALK ${target.label}` : target.label,
      bg: this.muted ? [90, 18, 18] : [16, 42, 32],
    })
  }

  async paint(indexes = null) {
    if (!this.d200) return
    const wide = this.widePng()
    if (!indexes || !this.painted) {
      const buttons = LCD_SLOTS.map((_, index) => this.keyPng(index))
      const zip = await buildButtonZip(buttons, wide)
      for (const packet of buildChunkedPackets(Command.SET_BUTTONS, zip)) writeD200(this.d200, packet)
      this.painted = true
      return
    }
    const buttons = [...new Set(indexes)].map((index) => this.keyPng(index))
    const zip = await buildPartialZip(buttons, wide)
    for (const packet of buildChunkedPackets(Command.PARTIAL_BUTTONS, zip)) writeD200(this.d200, packet)
  }

  writeAu05(message) {
    if (!this.au05) return
    try {
      this.au05.write([...encodeReport(message)])
    } catch (err) {
      console.error('AU05 write failed', err)
    }
  }

  applyLight(live) {
    const level = live ? 16 : 0
    this.writeAu05(lightMode(live ? LIGHT_MODE_WORKING : LIGHT_MODE_OFF))
    this.writeAu05(lightBrightness(live ? 15 : 1))
    this.writeAu05(lightBrightness(live ? level : 1))
    for (let led = 0; led < 4; led++) {
      this.writeAu05(lightWorkType(led, live ? 1 : 0))
      this.writeAu05(lightWorkTime(led, live ? 255 : 0))
      this.writeAu05(lightAlwaysOn(led, live ? level : 0))
    }
    this.writeAu05(lightCommit())
    this.writeAu05(lightQuery())
  }

  async setMuted(muted) {
    this.muted = muted
    this.writeAu05(micEnable(!muted))
    this.applyLight(!muted)
    await setSystemInputMuted(muted)
    console.log(`${muted ? 'MASTER MUTE' : 'MASTER LIVE'}`)
    await this.paint()
  }

  async toggleAppMute() {
    const target = this.current()
    const muted = !this.appMuted.has(target.id)
    if (muted) this.appMuted.add(target.id)
    else this.appMuted.delete(target.id)
    const bundle = target.bundle || (await bundleIdForApp(target.app))
    try {
      if (bundle) await setAppSpeakerMuted(bundle, muted)
    } catch (err) {
      console.error('speaker mute failed', err.message)
    }
    console.log(`${muted ? 'APP MUTE' : 'APP LIVE'} -> ${target.label}`)
    await this.paint([this.selected, 8, 11])
  }

  async select(index, launch) {
    if (!this.targets.length) return
    const previous = this.selected
    this.selected = ((index % this.targets.length) + this.targets.length) % this.targets.length
    const target = this.current()
    console.log(`target ${target.label}`)
    if (launch && target.app) await openApp(target.app)
    await this.paint([previous, this.selected, 11])
  }

  nudge(step) {
    this.knobDelta += step
    if (this.knobTimer) return
    this.knobTimer = setTimeout(() => {
      const delta = this.knobDelta
      this.knobDelta = 0
      this.knobTimer = null
      if (delta) this.queue(() => this.select(this.selected + delta, false))
    }, 24)
  }

  async onD200(event) {
    if (event.type === 'encoder') {
      if (event.action === 'left') this.nudge(-1)
      if (event.action === 'right') this.nudge(1)
      if (event.action === 'press') await this.select(this.selected, true)
      return
    }
    if (event.action !== 'press') return
    const slot = slotFromIndex(event.index)
    if (!slot) return
    const index = event.index
    if (index < this.targets.length) {
      await this.select(index, true)
      return
    }
    if (index === 8) await this.toggleAppMute()
    if (index === 9) await this.copyClipboard()
    if (index === 10) await this.setMuted(!this.muted)
    if (index === 11 && this.current().app) await openApp(this.current().app)
    if (index === 12) await this.pasteClipboard()
  }

  async copyClipboard() {
    await sendKey(KEY.c, ['command'])
    console.log('COPY')
  }

  async pasteClipboard() {
    await sendKey(KEY.v, ['command'])
    console.log('PASTE')
  }

  async focusedTarget() {
    const name = await frontmostApp()
    const match = this.targets.find((item) => appMatches(name, item.app))
    if (match) return match
    return { id: name || 'front', label: (name || 'APP').toUpperCase(), app: name, kind: 'app', voice: [] }
  }

  async talk() {
    const target = await this.focusedTarget()
    if (this.appMuted.has(target.id)) {
      console.log(`APP MUTE blocks ${target.label}`)
      await this.paint()
      return
    }
    if (this.muted) await this.setMuted(false)
    else {
      await setSystemInputMuted(false)
      this.writeAu05(micEnable(true))
      this.applyLight(true)
    }
    if (this.listening) {
      console.log(`TALK already -> ${target.label} (${target.app || 'front'})`)
      return
    }
    await sendChords(target.voice ?? [])
    this.listening = true
    if (process.platform === 'darwin') {
      const beep = spawn('afplay', ['/System/Library/Sounds/Tink.aiff'], { stdio: 'ignore', detached: true })
      beep.unref()
    }
    console.log(`TALK -> ${target.label} (${target.app || 'front'})`)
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
    const target = await this.focusedTarget()
    if (this.listening) {
      await sendChords(target.voice ?? [])
      await new Promise((resolve) => setTimeout(resolve, 3500))
      this.listening = false
    }
    await sendKey(KEY.return)
    console.log(`SEND -> ${target.label} (${target.app || 'front'})`)
    await this.paint()
  }

  async cancelVoice() {
    const target = await this.focusedTarget()
    await sendKey(KEY.escape)
    this.listening = false
    console.log(`CANCEL -> ${target.label} (${target.app || 'front'})`)
    await this.paint()
  }

  async onAu05(name, down) {
    if (!down) return
    if (name === 'mic') await this.talk()
    if (name === 'check') await this.sendVoice()
    if (name === 'cancel') await this.cancelVoice()
    if (name === 'knob') await this.select(this.selected, true)
    if (name === 'right') this.nudge(1)
    if (name === 'left') this.nudge(-1)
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
      this.painted = false
    })
    this.painted = false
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
        this.writeAu05(micEnable(!this.muted))
        this.applyLight(!this.muted)
        if (!this.lightTimer) {
          this.lightTimer = setInterval(() => this.applyLight(!this.muted), 40000)
        }
        console.log('AU05 session ready')
        return
      }
      if (isHeartbeat(plain)) return
      const light = parseLightReply(plain)
      if (light) {
        console.log(
          `AU05 light mode=${light.mode} brightness=${light.brightness} alwaysOn=${light.alwaysOn.join(',')}`,
        )
        return
      }
      const key = parseKeyEvent(plain)
      if (key) {
        if (key.down) console.log(`AU05 ${key.name}`)
        this.queue(() => this.onAu05(key.name, key.down))
      }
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

function startAppMute() {
  if (process.platform !== 'darwin') return
  const app = join(homedir(), 'Applications/AppMute.app')
  if (!existsSync(app)) {
    console.log('AppMute.app missing')
    return
  }
  spawn('open', ['-a', app], { stdio: 'ignore', detached: true }).unref()
}

startAppMute()
const desk = new Desk(loadConfig())
desk.startD200()
desk.startAu05()
const deskSock = join(homedir(), 'Library/Application Support/UlanziMicPad/desk.sock')
try {
  unlinkSync(deskSock)
} catch {}
createServer((sock) => {
  sock.on('data', (chunk) => {
    const line = chunk.toString().trim()
    if (line === 'mic') desk.queue(() => desk.talk())
    if (line === 'check') desk.queue(() => desk.sendVoice())
    if (line === 'cancel') desk.queue(() => desk.cancelVoice())
    sock.end('OK\n')
  })
}).listen(deskSock)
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
