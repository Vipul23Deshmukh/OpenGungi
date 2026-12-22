import * as THREE from 'three'
import type { Player } from '../types/exhibition'

const textureCache = new Map<string, THREE.CanvasTexture>()

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  return [canvas, ctx]
}

/** Simple deterministic hash for organic wood grain without flicker. */
function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

export interface WoodTextureSet {
  map: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
}

/**
 * Generates seamless dark polished walnut/lacquer wood maps.
 */
export function getDarkWoodTextures(variant: 'frame' | 'black' | 'central' | 'white' = 'frame'): WoodTextureSet {
  const key = `wood-${variant}`
  const existingMap = textureCache.get(`${key}-map`)
  const existingRough = textureCache.get(`${key}-rough`)
  const existingBump = textureCache.get(`${key}-bump`)
  if (existingMap && existingRough && existingBump) {
    return { map: existingMap, roughnessMap: existingRough, bumpMap: existingBump }
  }

  const size = 512
  const [cMap, ctxMap] = makeCanvas(size, size)
  const [cRough, ctxRough] = makeCanvas(size, size)
  const [cBump, ctxBump] = makeCanvas(size, size)

  const palettes: Record<typeof variant, [string, string, string]> = {
    frame: ['#1a110b', '#2b1b11', '#120b07'],
    black: ['#171310', '#231b15', '#100d0b'],
    central: ['#281a11', '#382518', '#1b110b'],
    white: ['#36281e', '#4b3729', '#271c14'],
  }

  const [base, mid, dark] = palettes[variant]
  ctxMap.fillStyle = base
  ctxMap.fillRect(0, 0, size, size)

  ctxRough.fillStyle = variant === 'frame' ? '#3d3d3d' : '#585858'
  ctxRough.fillRect(0, 0, size, size)

  ctxBump.fillStyle = '#808080'
  ctxBump.fillRect(0, 0, size, size)

  const offset = variant === 'frame' ? 0 : variant === 'black' ? 40 : variant === 'central' ? 80 : 120

  // Subtle horizontal flowing wood grain bands
  for (let i = 0; i < 160; i++) {
    const y0 = (i / 160) * size
    const alpha = 0.08 + seeded(i + offset) * 0.16
    const useMid = seeded(i * 1.7 + offset) > 0.45
    const amp = 3 + seeded(i * 2.3 + offset) * 10
    const freq = 0.008 + seeded(i * 3.1 + offset) * 0.015
    const phase = seeded(i * 4.7 + offset) * Math.PI * 2
    const thickness = 1 + seeded(i * 5.9 + offset) * 4.5

    ctxMap.beginPath()
    ctxRough.beginPath()
    ctxBump.beginPath()

    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin(x * freq + phase) * amp
      if (x === 0) {
        ctxMap.moveTo(x, y)
        ctxRough.moveTo(x, y)
        ctxBump.moveTo(x, y)
      } else {
        ctxMap.lineTo(x, y)
        ctxRough.lineTo(x, y)
        ctxBump.lineTo(x, y)
      }
    }

    ctxMap.strokeStyle = useMid ? mid : dark
    ctxMap.globalAlpha = alpha
    ctxMap.lineWidth = thickness
    ctxMap.stroke()

    const rVal = useMid ? 72 : 108
    ctxRough.strokeStyle = `rgb(${rVal},${rVal},${rVal})`
    ctxRough.globalAlpha = 0.28
    ctxRough.lineWidth = thickness
    ctxRough.stroke()

    const bVal = useMid ? 152 : 104
    ctxBump.strokeStyle = `rgb(${bVal},${bVal},${bVal})`
    ctxBump.globalAlpha = 0.25
    ctxBump.lineWidth = thickness
    ctxBump.stroke()
  }

  // Fine pore streaks
  ctxMap.globalAlpha = 0.06
  ctxBump.globalAlpha = 0.12
  for (let i = 0; i < 420; i++) {
    const x = seeded(i * 7.1 + offset) * size
    const y = seeded(i * 9.3 + offset) * size
    const len = 12 + seeded(i * 11.5 + offset) * 52
    ctxMap.fillStyle = '#090604'
    ctxMap.fillRect(x, y, len, 1)
    ctxBump.fillStyle = '#555555'
    ctxBump.fillRect(x, y, len, 1)
  }

  ctxMap.globalAlpha = 1
  ctxRough.globalAlpha = 1
  ctxBump.globalAlpha = 1

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas)
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 8
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    return tex
  }

  const map = configure(cMap, true)
  const roughnessMap = configure(cRough, false)
  const bumpMap = configure(cBump, false)

  textureCache.set(`${key}-map`, map)
  textureCache.set(`${key}-rough`, roughnessMap)
  textureCache.set(`${key}-bump`, bumpMap)

  return { map, roughnessMap, bumpMap }
}

/**
 * Generates a crisp circular Japanese kanji medallion texture for piece faces.
 */
export function getKanjiTexture(kanji: string, player: Player): THREE.CanvasTexture {
  const key = `kanji-${player}-${kanji}`
  const existing = textureCache.get(key)
  if (existing) return existing

  const size = 256
  const [canvas, ctx] = makeCanvas(size, size)
  const cx = size / 2
  const cy = size / 2

  ctx.clearRect(0, 0, size, size)

  // Subtle radial medallion backdrop
  const grad = ctx.createRadialGradient(cx - 18, cy - 22, 12, cx, cy, size * 0.48)
  if (player === 'black') {
    grad.addColorStop(0, '#27201a')
    grad.addColorStop(0.7, '#15110e')
    grad.addColorStop(1, '#0d0a08')
  } else {
    grad.addColorStop(0, '#fbf5ea')
    grad.addColorStop(0.7, '#eadec8')
    grad.addColorStop(1, '#d5c4a7')
  }

  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.47, 0, Math.PI * 2)
  ctx.fillStyle = grad
  ctx.fill()

  // Fine gold ring inlay
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.435, 0, Math.PI * 2)
  ctx.strokeStyle = player === 'black' ? '#c9a252' : '#9c7834'
  ctx.lineWidth = 5
  ctx.stroke()

  // Inner hairline ring
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.39, 0, Math.PI * 2)
  ctx.strokeStyle = player === 'black' ? 'rgba(201,162,82,0.35)' : 'rgba(156,120,52,0.35)'
  ctx.lineWidth = 2
  ctx.stroke()

  // Subtle engraved shadow
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 132px "Noto Serif JP", "Yu Mincho", "Hiragino Mincho ProN", serif'

  if (player === 'black') {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillText(kanji, cx + 2, cy + 8)
    // Gold-leaf kanji
    const kg = ctx.createLinearGradient(0, cy - 60, 0, cy + 60)
    kg.addColorStop(0, '#f7e5b9')
    kg.addColorStop(0.5, '#dfc07a')
    kg.addColorStop(1, '#b88d3c')
    ctx.fillStyle = kg
    ctx.fillText(kanji, cx, cy + 5)
  } else {
    ctx.fillStyle = 'rgba(255,250,240,0.85)'
    ctx.fillText(kanji, cx + 1.5, cy + 7.5)
    // Deep sumi-ink kanji with hint of warm espresso
    ctx.fillStyle = '#231c15'
    ctx.fillText(kanji, cx, cy + 5)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  textureCache.set(key, tex)
  return tex
}

/**
 * Generates crisp engraved gold coordinate label texture for board borders.
 */
export function getCoordinateTexture(label: string): THREE.CanvasTexture {
  const key = `coord-${label}`
  const existing = textureCache.get(key)
  if (existing) return existing

  const size = 128
  const [canvas, ctx] = makeCanvas(size, size)

  ctx.clearRect(0, 0, size, size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif'

  // Soft dark recess shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
  ctx.fillText(label, size / 2 + 1.5, size / 2 + 3.5)

  // Warm gold leaf gradient
  const grad = ctx.createLinearGradient(0, 28, 0, 100)
  grad.addColorStop(0, '#f3deaa')
  grad.addColorStop(0.5, '#cfa858')
  grad.addColorStop(1, '#9c7831')
  ctx.fillStyle = grad
  ctx.fillText(label, size / 2, size / 2 + 2)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  textureCache.set(key, tex)
  return tex
}

/**
 * Generates a subtle radial gold-accent vignette table surface texture.
 */
export function getTabletopTexture(): THREE.CanvasTexture {
  const key = 'tabletop'
  const existing = textureCache.get(key)
  if (existing) return existing

  const size = 512
  const [canvas, ctx] = makeCanvas(size, size)
  const cx = size / 2
  const cy = size / 2

  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.52)
  grad.addColorStop(0, '#1e1611')
  grad.addColorStop(0.45, '#120d0a')
  grad.addColorStop(1, '#070605')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // Subtle concentric woven matte grain
  ctx.strokeStyle = 'rgba(210, 175, 110, 0.035)'
  ctx.lineWidth = 1.5
  for (let r = 80; r < size * 0.55; r += 26) {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  textureCache.set(key, tex)
  return tex
}
