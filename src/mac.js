import { execFile } from 'node:child_process'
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

export async function sendKey(key, modifiers = []) {
  if (process.platform !== 'darwin') {
    console.log(`[dry] key ${modifiers.join('+')} ${key}`)
    return
  }
  const using = modifiers.length ? ` using {${modifiers.map((m) => `${m} down`).join(', ')}}` : ''
  const script = `tell application "System Events" to key code ${key}${using}`
  await execFileAsync('osascript', ['-e', script], { timeout: 2500 })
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

export async function waitForApp(appName, timeoutMs = 2500) {
  if (process.platform !== 'darwin') return true
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      const { stdout } = await execFileAsync('osascript', [
        '-e',
        'tell application "System Events" to get name of first process whose frontmost is true',
      ])
      if (stdout.trim() === appName) return true
    } catch (err) {
      console.error('frontmost check failed', err.stderr || err.message)
      return false
    }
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
}
