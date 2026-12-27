import { randomBytes, randomUUID } from 'node:crypto'
import JSZip from 'jszip'
import { isPayloadSafe } from './d200-protocol.js'

const FONT = {
  Align: 'bottom',
  Color: 0xffffff,
  FontName: 'Source Han Sans SC',
  ShowTitle: false,
  Size: 10,
  Weight: 80,
}

async function compress(manifest, icons, dummy) {
  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify(manifest))
  if (dummy) zip.file('dummy.txt', dummy)
  const images = zip.folder('Images')
  for (const [id, data] of icons) images.file(`${id}.png`, data)
  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 1 },
  })
}

export async function buildPartialZip(buttons, backgroundPng) {
  return buildButtonZip(buttons, backgroundPng)
}

export async function buildButtonZip(buttons, backgroundPng) {
  const manifest = {}
  const icons = new Map()
  for (const button of buttons) {
    const key = `${button.col}_${button.row}`
    const view = { Font: FONT, Text: '' }
    if (button.png) {
      const id = randomUUID()
      view.Icon = `Images/${id}.png`
      icons.set(id, button.png)
    }
    manifest[key] = { State: 0, ViewParam: [view] }
  }
  const wide = manifest['3_2'] ?? { State: 0, ViewParam: [{ Font: FONT, Text: '' }] }
  wide.SmallViewMode = 2
  if (backgroundPng) {
    const id = randomUUID()
    icons.set(id, backgroundPng)
    wide.ViewParam = [{ Font: FONT, Icon: `Images/${id}.png`, Text: '' }]
  }
  manifest['3_2'] = wide

  let payload = await compress(manifest, icons, '')
  for (let retries = 1; !isPayloadSafe(payload); retries++) {
    if (retries > 64) throw new Error('D200 ZIP stayed unsafe after 64 retries')
    payload = await compress(manifest, icons, randomBytes(8 * retries).toString('hex'))
  }
  return payload
}
