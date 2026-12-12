import fs from 'node:fs/promises'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import pngToIco from 'png-to-ico'

// Parametri configurabili
const S = 2048 // Supersampling ad alta risoluzione
const OUTPUT_DIR = path.resolve('build')
const PNG_OUTPUT_SIZE = 512
const ICO_SIZES = [256, 128, 64, 48, 32, 24, 16]

const TOP_COLOR = [17, 32, 56]
const BOTTOM_COLOR = [8, 13, 24]
const BG_INSET = 64
const BG_RADIUS = 440

const HUB_RADIUS = 590
const NODE_COLORS = [
  [51, 140, 237], // blu
  [231, 102, 36], // arancio
  [0, 168, 136], // acqua
  [210, 142, 5], // giallo
]
const NODE_ANGLES = [-135, -45, 45, 135]

function rgba([r, g, b], a = 1) {
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/**
 * Disegna un rettangolo con angoli arrotondati sul path corrente del contesto.
 */
function traceRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.arcTo(x + width, y, x + width, y + r, r)
  ctx.lineTo(x + width, y + height - r)
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r)
  ctx.lineTo(x + r, y + height)
  ctx.arcTo(x, y + height, x, y + height - r, r)
  ctx.lineTo(x, y + r)
  ctx.arcTo(x, y, x + r, y, r)
  ctx.closePath()
}

function drawCircle(ctx, x, y, radius, fillStyle) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = fillStyle
  ctx.fill()
}

async function generateIcons() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true })

  const canvas = createCanvas(S, S)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // 1. Sfondo: quadrato arrotondato con sfumatura verticale
  ctx.save()
  traceRoundedRect(ctx, BG_INSET, BG_INSET, S - BG_INSET * 2, S - BG_INSET * 2, BG_RADIUS)
  ctx.clip()

  const gradient = ctx.createLinearGradient(0, 0, 0, S)
  gradient.addColorStop(0, rgba(TOP_COLOR, 1))
  gradient.addColorStop(1, rgba(BOTTOM_COLOR, 1))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, S, S)
  ctx.restore()

  const cx = S / 2
  const cy = S / 2

  const points = NODE_ANGLES.map((angleDeg) => {
    const rad = (angleDeg * Math.PI) / 180
    return {
      x: cx + HUB_RADIUS * Math.cos(rad),
      y: cy + HUB_RADIUS * Math.sin(rad),
    }
  })

  // 2. Bagliore dietro al nodo centrale
  ctx.save()
  ctx.filter = 'blur(120px)'
  drawCircle(ctx, cx, cy, 330, rgba([0, 168, 136], 150 / 255))
  ctx.restore()

  // 3. Collegamenti centro -> nodi, colorati come il nodo
  ctx.lineCap = 'round'
  ctx.lineWidth = 64
  points.forEach((pt, idx) => {
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(pt.x, pt.y)
    ctx.strokeStyle = rgba(NODE_COLORS[idx], 1)
    ctx.stroke()
  })

  // 4. Anello tra i nodi (suggerisce l'integrazione)
  ctx.lineWidth = 22
  ctx.strokeStyle = rgba([156, 156, 156], 90 / 255)
  for (let i = 0; i < points.length; i += 1) {
    const p1 = points[i]
    const p2 = points[(i + 1) % points.length]
    ctx.beginPath()
    ctx.moveTo(p1.x, p1.y)
    ctx.lineTo(p2.x, p2.y)
    ctx.stroke()
  }

  // 5. Nodi satellite con bordo scuro
  points.forEach((pt, idx) => {
    drawCircle(ctx, pt.x, pt.y, 170, rgba([8, 13, 24], 1))
    drawCircle(ctx, pt.x, pt.y, 140, rgba(NODE_COLORS[idx], 1))
  })

  // 6. Nodo centrale
  drawCircle(ctx, cx, cy, 250, rgba([8, 13, 24], 1))
  drawCircle(ctx, cx, cy, 215, rgba([236, 244, 250], 1))
  drawCircle(ctx, cx, cy, 95, rgba([8, 13, 24], 1))

  // 7. Resize a 512x512 e salvataggio build/icon.png
  const pngCanvas = createCanvas(PNG_OUTPUT_SIZE, PNG_OUTPUT_SIZE)
  const pngCtx = pngCanvas.getContext('2d')
  pngCtx.imageSmoothingEnabled = true
  pngCtx.imageSmoothingQuality = 'high'
  pngCtx.drawImage(canvas, 0, 0, PNG_OUTPUT_SIZE, PNG_OUTPUT_SIZE)

  const icon512Buffer = pngCanvas.toBuffer('image/png')
  await fs.writeFile(path.join(OUTPUT_DIR, 'icon.png'), icon512Buffer)

  // 8. Generazione build/icon.ico dai frame ridimensionati
  const icoFrames = await Promise.all(
    ICO_SIZES.map(async (size) => {
      const frameCanvas = createCanvas(size, size)
      const frameCtx = frameCanvas.getContext('2d')
      frameCtx.imageSmoothingEnabled = true
      frameCtx.imageSmoothingQuality = 'high'
      frameCtx.drawImage(canvas, 0, 0, size, size)
      return frameCanvas.toBuffer('image/png')
    }),
  )

  const icoBuffer = await pngToIco(icoFrames)
  await fs.writeFile(path.join(OUTPUT_DIR, 'icon.ico'), icoBuffer)

  console.log('ok')
}

generateIcons().catch((err) => {
  console.error('Errore durante la generazione delle icone:', err)
  process.exitCode = 1
})
