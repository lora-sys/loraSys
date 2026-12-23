import * as THREE from 'three'

export interface LabelOptions {
  title: string
  artist: string
  accent: string
  coverUrl?: string
  variation?: number
}

const LABEL_UV = { x: 0.5, y: 0.5, radius: 0.18, size: 512 }

/** Paint a per-track Mochi label onto the Tripo disc's own 1024px UV texture. */
export function applyLabelToDiscTexture(
  base: THREE.Texture,
  options: LabelOptions
): THREE.CanvasTexture | null {
  const image = base.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined
  if (!image || !('width' in image) || !('height' in image)) return null
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(image, 0, 0)

  const cx = LABEL_UV.x * canvas.width
  const cy = (1 - LABEL_UV.y) * canvas.height
  const r = LABEL_UV.radius * Math.min(canvas.width, canvas.height)
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = options.accent
  ctx.fill()
  ctx.strokeStyle = '#fff9ee'
  ctx.lineWidth = Math.max(2, r * 0.025)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgb(255 249 238 / 0.6)'
  ctx.lineWidth = Math.max(1, r * 0.01)
  ctx.stroke()

  const drawMochi = () => {
    const s = r / 160
    ctx.fillStyle = '#fff9ee'
    ctx.beginPath()
    ctx.arc(cx, cy - 6 * s, 58 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx - 46 * s, cy - 54 * s, 17 * s, 0, Math.PI * 2)
    ctx.arc(cx + 46 * s, cy - 54 * s, 17 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#332a24'
    ctx.beginPath()
    ctx.arc(cx - 20 * s, cy - 12 * s, 5 * s, 0, Math.PI * 2)
    ctx.arc(cx + 20 * s, cy - 12 * s, 5 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e04a34'
    ctx.beginPath()
    ctx.arc(cx, cy + 12 * s, 7 * s, 0, Math.PI * 2)
    ctx.fill()
  }

  if (options.coverUrl) {
    const cover = new Image()
    cover.crossOrigin = 'anonymous'
    cover.onload = () => {
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(cover, cx - r * 0.82, cy - r * 0.82, r * 1.64, r * 1.64)
      ctx.restore()
      drawMochi()
      texture.needsUpdate = true
    }
    cover.src = options.coverUrl
  } else {
    drawMochi()
  }

  ctx.fillStyle = '#fff9ee'
  ctx.font = `600 ${Math.max(10, r * 0.12)}px "Space Grotesk", sans-serif`
  ctx.textAlign = 'center'
  ctx.fillText(options.title.slice(0, 22), cx, cy - r * 0.62)
  ctx.font = `500 ${Math.max(8, r * 0.095)}px "Space Grotesk", sans-serif`
  ctx.fillText(options.artist.slice(0, 26), cx, cy + r * 0.78)
  ctx.restore()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
