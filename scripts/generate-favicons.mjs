import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ICON_VERSION = '20261221'
const SOURCE_IMAGE = process.argv[2]
const OUTPUT_DIR = resolve(
  process.argv[3] ?? fileURLToPath(new URL('../public/favicon/', import.meta.url))
)
const SIZES = [16, 32, 48, 180, 192, 512]

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#171511"/>
  <rect x="184" y="64" width="272" height="384" rx="64" fill="#F28C28"/>
  <path d="M 240 136 V 352 H 392" fill="none" stroke="#171511" stroke-width="72" stroke-linecap="round" stroke-linejoin="round"/>
  <g fill="#F28C28">
    <circle cx="96" cy="218" r="22"/>
    <circle cx="132" cy="244" r="22"/>
    <circle cx="120" cy="288" r="22"/>
    <circle cx="72" cy="288" r="22"/>
    <circle cx="60" cy="244" r="22"/>
  </g>
  <circle cx="96" cy="256" r="14" fill="#171511"/>
</svg>
`

function createIco(images) {
  const headerSize = 6 + images.length * 16
  const directory = Buffer.alloc(headerSize)
  directory.writeUInt16LE(0, 0)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(images.length, 4)

  let imageOffset = headerSize
  images.forEach(({ size, data }, index) => {
    const entry = headerSize - (images.length - index) * 16
    directory.writeUInt8(size, entry)
    directory.writeUInt8(size, entry + 1)
    directory.writeUInt16LE(1, entry + 4)
    directory.writeUInt16LE(32, entry + 6)
    directory.writeUInt32LE(data.length, entry + 8)
    directory.writeUInt32LE(imageOffset, entry + 12)
    imageOffset += data.length
  })

  // PNG payloads keep the small ICO entries crisp while remaining valid Vista+ icons.
  return Buffer.concat([directory, ...images.map(({ data }) => data)])
}

await mkdir(OUTPUT_DIR, { recursive: true })

const pngs = new Map()
for (const size of SIZES) {
  const input = SOURCE_IMAGE ? SOURCE_IMAGE : Buffer.from(svg)
  const data = await sharp(input)
    .resize(size, size, { fit: 'contain', background: '#171511' })
    .png({ compressionLevel: 9 })
    .toBuffer()
  pngs.set(size, data)
  await writeFile(`${OUTPUT_DIR}/lora-mark-${size}.png`, data)
}

const ico = createIco(
  [16, 32, 48].map((size) => ({
    size,
    data: pngs.get(size)
  }))
)
await writeFile(`${OUTPUT_DIR}/lora-mark.ico`, ico)

const manifest = {
  name: 'Lora — AI Agent Developer',
  short_name: 'Lora',
  icons: [
    {
      src: `lora-mark-192.png?v=${ICON_VERSION}`,
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any'
    },
    {
      src: `lora-mark-512.png?v=${ICON_VERSION}`,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any'
    }
  ],
  theme_color: '#171511',
  background_color: '#171511',
  display: 'standalone',
  start_url: '../',
  scope: '../'
}
await writeFile(`${OUTPUT_DIR}/site.webmanifest`, `${JSON.stringify(manifest, null, 2)}\n`)

const compatibilityFiles = {
  'favicon-16x16.png': 'lora-mark-16.png',
  'favicon-32x32.png': 'lora-mark-32.png',
  'favicon.ico': 'lora-mark.ico',
  'apple-touch-icon.png': 'lora-mark-180.png',
  'android-chrome-192x192.png': 'lora-mark-192.png',
  'android-chrome-512x512.png': 'lora-mark-512.png',
  'lora-wave-16.png': 'lora-mark-16.png',
  'lora-wave-32.png': 'lora-mark-32.png',
  'lora-wave-180.png': 'lora-mark-180.png',
  'lora-wave-192.png': 'lora-mark-192.png',
  'lora-wave-512.png': 'lora-mark-512.png',
  'lora-wave.ico': 'lora-mark.ico',
  'lora-v4-favicon-16x16.png': 'lora-mark-16.png',
  'lora-v4-favicon-32x32.png': 'lora-mark-32.png',
  'lora-v4-favicon.ico': 'lora-mark.ico',
  'lora-v4-apple-touch-icon.png': 'lora-mark-180.png',
  'lora-v4-android-chrome-192x192.png': 'lora-mark-192.png',
  'lora-v4-android-chrome-512x512.png': 'lora-mark-512.png',
  'lora-v4-mark-512.png': 'lora-mark-512.png'
}

await Promise.all(
  Object.entries(compatibilityFiles).map(([target, source]) =>
    copyFile(`${OUTPUT_DIR}/${source}`, `${OUTPUT_DIR}/${target}`)
  )
)

console.log(`Generated Lora icons in ${OUTPUT_DIR}`)
