import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const CONFIG_PATH = join(homedir(), '.ulanzi-desk.json')
export const KEY_COUNT = 13
export const DEFAULT_ACTIONS = ['appMute', 'copy', 'masterMute', 'focus', 'paste']

export function defaultKeys(targets = []) {
  const keys = targets.slice(0, KEY_COUNT).map((item) => `target:${item.id}`)
  for (const action of DEFAULT_ACTIONS) {
    if (keys.length >= KEY_COUNT) break
    keys.push(`action:${action}`)
  }
  while (keys.length < KEY_COUNT) keys.push('empty')
  return keys
}

export function parseKey(token) {
  if (!token || token === 'empty') return { type: 'empty' }
  if (token.startsWith('target:')) return { type: 'target', id: token.slice(7) }
  if (token.startsWith('action:')) return { type: 'action', action: token.slice(7) }
  return { type: 'empty' }
}

function mergeTarget(base, overlay) {
  return { ...base, ...overlay, id: overlay.id ?? base.id }
}

export function normalizeConfig(defaults, saved = {}) {
  const defaultTargets = defaults.targets ?? []
  const savedTargets = Array.isArray(saved.targets) ? saved.targets : []
  const legacy = savedTargets.length > 0 && savedTargets.every((item) => !item.logo && !item.voice)
  let targets
  if (!savedTargets.length) {
    targets = defaultTargets
  } else if (legacy) {
    const byId = new Map(savedTargets.map((item) => [item.id, item]))
    const seen = new Set()
    targets = []
    for (const item of savedTargets) {
      const base = defaultTargets.find((entry) => entry.id === item.id) ?? { id: item.id, label: item.id.toUpperCase() }
      targets.push(mergeTarget(base, { app: item.app ?? base.app }))
      seen.add(item.id)
    }
    for (const item of defaultTargets) {
      if (!seen.has(item.id)) targets.push(item)
    }
  } else {
    const byId = new Map(defaultTargets.map((item) => [item.id, item]))
    targets = savedTargets.map((item) => mergeTarget(byId.get(item.id) ?? {}, item))
  }

  const keys = Array.isArray(saved.keys) && saved.keys.length === KEY_COUNT ? saved.keys : defaultKeys(targets)
  return {
    brightness: saved.brightness ?? defaults.brightness ?? 80,
    targets,
    keys,
    sounds: saved.sounds !== false,
  }
}

export function loadConfig() {
  const defaults = JSON.parse(readFileSync(join(ROOT, 'config.example.json'), 'utf8'))
  if (!existsSync(CONFIG_PATH)) copyFileSync(join(ROOT, 'config.example.json'), CONFIG_PATH)
  const saved = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'))
  const config = normalizeConfig(defaults, saved)
  if (!Array.isArray(saved.keys) || saved.targets?.some((item) => !item.logo)) {
    saveConfig(config)
  }
  return config
}

export function saveConfig(config) {
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`)
  return config
}

export function targetsFromKeys(keys, targets) {
  const byId = new Map(targets.map((item) => [item.id, item]))
  const ordered = []
  const seen = new Set()
  for (const token of keys) {
    const parsed = parseKey(token)
    if (parsed.type !== 'target' || seen.has(parsed.id) || !byId.has(parsed.id)) continue
    ordered.push(byId.get(parsed.id))
    seen.add(parsed.id)
  }
  for (const item of targets) {
    if (!seen.has(item.id)) ordered.push(item)
  }
  return ordered
}
