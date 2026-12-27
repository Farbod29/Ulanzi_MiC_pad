import { execFile } from 'node:child_process'
import { createConnection } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function openApp(appName) {
  if (process.platform !== 'darwin') {
    console.log(`[dry] open -a ${appName}`)
    return
  }
  await execFileAsync('open', ['-a', appName])
  await execFileAsync('osascript', ['-e', `tell application "${appName}" to activate`])
  await sleep(280)
}

export async function setSystemInputMuted(muted) {
  if (process.platform !== 'darwin') {
    console.log(`[dry] input mute=${muted}`)
    return
  }
  const script = muted ? 'set volume input volume 0' : 'set volume input volume 80'
  await execFileAsync('osascript', ['-e', script])
}

function nodeMicSocket() {
  return process.env.NODEMIC_SOCK || join(homedir(), 'Library/Application Support/UlanziMicPad/nodemic.sock')
}

function appMuteSocket() {
  return process.env.APPMUTE_SOCK || join(homedir(), 'Library/Application Support/UlanziMicPad/appmute.sock')
}

async function sendSock(path, payload) {
  return new Promise((resolve, reject) => {
    const sock = createConnection(path)
    let reply = ''
    const timer = setTimeout(() => {
      sock.destroy()
      reject(new Error(`${path} timeout`))
    }, 2500)
    sock.on('connect', () => sock.write(payload))
    sock.on('data', (chunk) => {
      reply += chunk.toString()
    })
    sock.on('end', () => {
      clearTimeout(timer)
      const line = reply.trim()
      if (line.startsWith('OK') || line.startsWith('PENDING')) resolve(line)
      else reject(new Error(line || `${path} failed`))
    })
    sock.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
  })
}

export async function bundleIdForApp(appName) {
  if (!appName || process.platform !== 'darwin') return ''
  try {
    const { stdout } = await execFileAsync('osascript', ['-e', `id of app "${appName}"`])
    return stdout.trim()
  } catch (err) {
    console.error('bundle id failed', appName, err.stderr || err.message)
    return ''
  }
}

export async function setAppSpeakerMuted(bundleId, muted) {
  if (!bundleId || process.platform !== 'darwin') {
    console.log(`[dry] speaker mute ${bundleId}=${muted}`)
    return
  }
  const line = await sendSock(appMuteSocket(), `${muted ? 'MUTE' : 'UNMUTE'} ${bundleId}\n`)
  console.log(`SPEAKER ${muted ? 'MUTE' : 'LIVE'} ${bundleId} ${line}`)
  if (!line.startsWith('OK') && !line.startsWith('PENDING')) {
    throw new Error(line || 'speaker mute failed')
  }
}

export async function sendKey(key, modifiers = []) {
  if (process.platform !== 'darwin') {
    console.log(`[dry] key ${modifiers.join('+')} ${key}`)
    return
  }
  const payload = `KEY ${key} ${modifiers.join(',')}\n`
  await new Promise((resolve, reject) => {
    const sock = createConnection(nodeMicSocket())
    let reply = ''
    const timer = setTimeout(() => {
      sock.destroy()
      reject(new Error('NodeMic key timeout'))
    }, 2500)
    sock.on('connect', () => sock.write(payload))
    sock.on('data', (chunk) => {
      reply += chunk.toString()
    })
    sock.on('end', () => {
      clearTimeout(timer)
      const line = reply.trim()
      if (line === 'OK') resolve()
      else reject(new Error(line || 'NodeMic key failed'))
    })
    sock.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
  })
  console.log(`KEY ok code=${key} mods=${modifiers.join('+') || '-'}`)
}

export async function sendChords(chords = []) {
  for (const chord of chords) {
    await sendKey(chord.key, chord.mods ?? [])
    await sleep(80)
  }
}

export async function frontmostApp() {
  if (process.platform !== 'darwin') return ''
  try {
    const { stdout: asn } = await execFileAsync('lsappinfo', ['front'])
    const { stdout } = await execFileAsync('lsappinfo', ['info', '-only', 'name', asn.trim()])
    const match = stdout.match(/"LSDisplayName"="([^"]+)"/)
    return match?.[1] ?? ''
  } catch (err) {
    console.error('frontmost app failed', err.stderr || err.message)
    return ''
  }
}

export function appMatches(frontName, appName) {
  const front = (frontName || '').toLowerCase()
  const app = (appName || '').toLowerCase()
  if (!front || !app) return false
  if (front === app) return true
  return app === 'cursor' && front === 'grok build'
}

export async function waitForApp(appName, timeoutMs = 2500) {
  if (process.platform !== 'darwin') return true
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (appMatches(await frontmostApp(), appName)) return true
    await sleep(120)
  }
  return false
}

export async function pressMicButton(appName) {
  if (process.platform !== 'darwin') {
    console.log(`[dry] press mic ${appName}`)
    return false
  }
  const script = `
tell application "System Events"
  tell process "${appName}"
    set frontmost to true
    set hits to {}
    repeat with e in (entire contents of window 1)
      try
        set label to ((name of e) as text) & " " & ((description of e) as text)
        if label contains "Start voice" or label contains "Dictat" or label contains "microphone" or label contains "Microphone" or label contains " mic" or label contains "Mic" then set end of hits to e
      end try
    end repeat
    if (count of hits) is 0 then return "none"
    click item 1 of hits
    return "clicked"
  end tell
end tell`
  try {
    const { stdout } = await execFileAsync('osascript', ['-e', script])
    console.log(`mic button ${stdout.trim()}`)
    return stdout.trim() === 'clicked'
  } catch (err) {
    console.error('mic button failed', err.stderr || err.message)
    return false
  }
}

export const KEY = {
  return: 36,
  escape: 53,
  c: 8,
  v: 9,
}
