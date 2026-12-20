import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodePng } from './png.js'

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons')
const cache = new Map()

export function loadIcon(name) {
  if (!name || name === 'mic') return null
  if (cache.has(name)) return cache.get(name)
  const path = join(DIR, `${name}.png`)
  if (!existsSync(path)) {
    cache.set(name, null)
    return null
  }
  const icon = decodePng(readFileSync(path))
  cache.set(name, icon)
  return icon
}
