import { drawFrame, type Atlas } from '../sprites.ts'
import { SKIES, skyAt } from './game.ts'

export const W = 360

/** Top, middle and bottom of each sky, then the color of its mist. */
const COLORS = [
  ['#58b9ff', '#a5e2ff', '#e6f8ff', '#ffffff'],
  ['#6f6fd0', '#ff9fae', '#ffd9a3', '#ffd7c4'],
  ['#1f2a4c', '#43548a', '#7383b0', '#66739f'],
  ['#0a1238', '#173a6b', '#2f7f92', '#7fc3d6'],
  ['#05061c', '#0f1546', '#1f3f86', '#4f8fe0'],
  ['#0b0322', '#2b0f55', '#5a2182', '#8f49c9'],
].map(row => row.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))))

/** Things that drift past, by the height they appear at. Depth sets how fast they pass. */
const SIGHTS: { art: string; at: number; x: number; size: number; depth: number; drift?: number; spin?: number }[] = [
  { art: 'kite', at: 2.2, x: 300, size: 66, depth: 1.3 },
  { art: 'balloon', at: 4.6, x: 62, size: 92, depth: 1 },
  { art: 'geese', at: 7, x: 0, size: 84, depth: 1.2, drift: 26 },
  { art: 'plane', at: 10.5, x: 90, size: 78, depth: 1.3, drift: -40 },
  { art: 'blimp', at: 14.2, x: 40, size: 104, depth: 0.9, drift: -13 },
  { art: 'geese', at: 16.5, x: 200, size: 60, depth: 0.7, drift: 20 },
  { art: 'probe', at: 27, x: 300, size: 74, depth: 1.1 },
  { art: 'probe', at: 34, x: 60, size: 58, depth: 0.8 },
  { art: 'satellite', at: 40, x: 284, size: 78, depth: 1.1, spin: 0.12 },
  { art: 'moon', at: 46, x: 84, size: 150, depth: 0.55 },
  { art: 'rocket', at: 50.5, x: 296, size: 84, depth: 1.4 },
  { art: 'satellite', at: 55, x: 58, size: 64, depth: 0.9, spin: -0.1 },
  { art: 'ring', at: 59, x: 282, size: 132, depth: 0.6 },
]
const DEEP = ['gas', 'ufo', 'ring', 'rocket', 'moon', 'ufo']

const smooth = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
const wrap = (value: number, size: number) => ((value % size) + size) % size
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const css = (c: number[], alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`

/** How strongly each sky shows at this height. Neighbors overlap around the border. */
const presence = (sky: number, height: number) =>
  (sky ? smooth(SKIES[sky].from - 1, SKIES[sky].from, height) : 1) * (sky + 1 < SKIES.length ? 1 - smooth(SKIES[sky + 1].from - 1, SKIES[sky + 1].from, height) : 1)

export function colorsAt(height: number): number[][] {
  const sky = skyAt(Math.max(0, height + 1))
  const t = sky ? smooth(SKIES[sky].from - 1, SKIES[sky].from, height) : 1
  return COLORS[sky].map((color, i) => mix(COLORS[Math.max(0, sky - 1)][i], color, t))
}

/** The page behind the board on wide screens. */
export function gradientAt(sky: number): string {
  const [top, middle, bottom] = COLORS[sky]
  return `linear-gradient(${css(top)}, ${css(middle)}, ${css(bottom)})`
}

export class Scene {
  private readonly blob = document.createElement('canvas')
  /** The northern lights are painted small and stretched, which keeps them soft. */
  private readonly veil = document.createElement('canvas')
  private tint = ''
  private readonly atlas: Atlas
  private readonly floors: HTMLImageElement[]
  private readonly still: boolean

  constructor(atlas: Atlas, floors: HTMLImageElement[], still: boolean) {
    this.atlas = atlas
    this.floors = floors
    this.still = still
    this.blob.width = this.blob.height = 128
    this.veil.width = 90
    this.veil.height = 180
  }

  /** A soft round puff in the mist color of the moment. */
  private puff(ctx: CanvasRenderingContext2D, color: number[], x: number, y: number, rx: number, ry: number, alpha: number) {
    const tint = css(color)
    if (tint !== this.tint) {
      this.tint = tint
      const brush = this.blob.getContext('2d')!
      const fade = brush.createRadialGradient(64, 64, 4, 64, 64, 64)
      fade.addColorStop(0, css(color, 1))
      fade.addColorStop(0.5, css(color, 0.75))
      fade.addColorStop(1, css(color, 0))
      brush.clearRect(0, 0, 128, 128)
      brush.fillStyle = fade
      brush.fillRect(0, 0, 128, 128)
    }
    ctx.globalAlpha = alpha
    ctx.drawImage(this.blob, x - rx, y - ry, rx * 2, ry * 2)
    ctx.globalAlpha = 1
  }

  draw(ctx: CanvasRenderingContext2D, H: number, height: number, clock: number) {
    const time = this.still ? 0 : clock
    const [top, middle, bottom, mist] = colorsAt(height)
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, css(top))
    sky.addColorStop(0.55, css(middle))
    sky.addColorStop(1, css(bottom))
    ctx.fillStyle = sky
    ctx.fillRect(-20, -20, W + 40, H + 40)

    const show = SKIES.map((_, i) => presence(i, height))
    const stars = show[3] * 0.7 + show[4] + show[5] + show[1] * 0.12
    if (stars > 0.02) {
      for (let i = 0; i < 90; i++) {
        const depth = 5 + i % 4 * 5
        ctx.globalAlpha = Math.min(1, stars) * (0.45 + 0.4 * Math.sin(time * (1 + i % 3 * 0.6) + i * 1.9))
        ctx.fillStyle = i % 7 ? '#fff' : i % 2 ? '#ffe6a8' : '#a8dcff'
        ctx.beginPath()
        ctx.arc((i * 83.7) % W, wrap(i * 137.3 + height * depth, H), 0.7 + i % 4 * 0.35, 0, 7)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    // A shooting star every so often.
    const shot = time % 7
    if (!this.still && shot < 0.7 && show[3] + show[4] + show[5] > 0.5) {
      const start = Math.floor(time / 7) * 97 % 200
      const x = start + shot * 260
      const y = 90 + start * 0.7 + shot * 130
      const tail = ctx.createLinearGradient(x, y, x - 70, y - 35)
      tail.addColorStop(0, `rgba(255,255,255,${0.9 - shot})`)
      tail.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.strokeStyle = tail
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - 70, y - 35)
      ctx.stroke()
    }
    if (show[0] > 0.02) {
      // The sun stays put while everything else falls away.
      const sun = ctx.createRadialGradient(292, H * 0.16, 6, 292, H * 0.16, 120)
      sun.addColorStop(0, `rgba(255,250,205,${show[0]})`)
      sun.addColorStop(0.24, `rgba(255,244,170,${show[0] * 0.75})`)
      sun.addColorStop(1, 'rgba(255,244,170,0)')
      ctx.fillStyle = sun
      ctx.fillRect(150, -20, 240, H * 0.16 + 150)
    }
    if (show[1] > 0.02) {
      const y = H * 0.56 + (height - 13) * 5
      const sun = ctx.createRadialGradient(180, y, 30, 180, y, 190)
      sun.addColorStop(0, `rgba(255,243,196,${show[1] * 0.95})`)
      sun.addColorStop(0.2, `rgba(255,214,140,${show[1] * 0.6})`)
      sun.addColorStop(1, 'rgba(255,190,140,0)')
      ctx.fillStyle = sun
      ctx.fillRect(-20, y - 190, W + 40, 380)
    }
    if (show[3] > 0.02) this.aurora(ctx, H, time, show[3])
    this.sights(ctx, H, height, time)

    // Far clouds drift by in the lower skies.
    const air = Math.max(show[0], show[1], show[2], show[3] * 0.4)
    if (air > 0.02) {
      for (let i = 0; i < 7; i++) {
        const depth = 0.05 + i % 3 * 0.04
        this.puff(ctx, mist, wrap(i * 131 + time * (3 + i % 3 * 3), W + 200) - 100, wrap(i * 173 + height * H * depth, H + 120) - 60, 74 + i % 3 * 26, 19 + i % 2 * 8, air * 0.5)
      }
    }
    for (const [i, image] of this.floors.entries()) {
      if (show[i] < 0.01) continue
      const { from } = SKIES[i]
      const until = SKIES[i + 1]?.from ?? from + 34
      const scale = Math.max((W + 24) / image.naturalWidth, H * 0.42 / image.naturalHeight)
      const w = image.naturalWidth * scale
      const h = image.naturalHeight * scale
      // The ground drops away as the bunny climbs.
      const sunk = Math.min(i ? 0.62 : 1.05, Math.max(0, (height - from + (i ? 0.6 : 0)) / (until - from)) * (i ? 0.62 : 1.05))
      ctx.globalAlpha = show[i]
      ctx.drawImage(image, (W - w) / 2, H - h + sunk * h + 6, w, h)
      ctx.globalAlpha = 1
    }
    if (show[2] > 0.02) this.storm(ctx, H, time, show[2])
  }

  private aurora(ctx: CanvasRenderingContext2D, H: number, time: number, alpha: number) {
    const brush = this.veil.getContext('2d')!
    brush.clearRect(0, 0, 90, 180)
    brush.globalCompositeOperation = 'lighter'
    for (let band = 0; band < 3; band++) {
      const color = ['64,255,190', '90,200,255', '190,120,255'][band]
      const base = 92 + band * 30
      const height = 74 - band * 8
      const light = brush.createLinearGradient(0, base - height, 0, base + 9)
      light.addColorStop(0, `rgba(${color},0)`)
      light.addColorStop(0.8, `rgba(${color},0.5)`)
      light.addColorStop(1, `rgba(${color},0)`)
      brush.fillStyle = light
      for (let x = 0; x < 90; x++) {
        const sway = Math.round((Math.sin(x * 0.064 + time * 0.5 + band * 2) * 30 + Math.sin(x * 0.16 - time * 0.33 + band) * 13) * 0.4)
        brush.globalAlpha = 0.6 + 0.4 * Math.sin(x * 0.28 + time * 0.9 + band * 3)
        brush.translate(0, sway)
        brush.fillRect(x, base - height, 1, height + 9)
        brush.translate(0, -sway)
      }
    }
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = alpha
    ctx.drawImage(this.veil, -6, 0, W + 12, H * 0.72)
    ctx.restore()
  }

  private storm(ctx: CanvasRenderingContext2D, H: number, time: number, alpha: number) {
    if (this.still) return
    ctx.strokeStyle = `rgba(200,220,255,${0.33 * alpha})`
    ctx.lineWidth = 1.3
    ctx.beginPath()
    for (let i = 0; i < 46; i++) {
      const y = wrap(i * 97 + time * (520 + i % 5 * 60), H + 40) - 20
      const x = wrap(i * 61.7 - y * 0.16, W + 20) - 10
      ctx.moveTo(x, y)
      ctx.lineTo(x - 3.4, y + 17)
    }
    ctx.stroke()
    // One soft flicker of far lightning, never a hard flash.
    const beat = time % 6.5
    if (beat < 0.5) {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 170)
      glow.addColorStop(0, `rgba(205,215,255,${0.34 * alpha * Math.sin(beat * Math.PI * 2)})`)
      glow.addColorStop(1, 'rgba(205,215,255,0)')
      ctx.save()
      ctx.translate(60 + Math.floor(time / 6.5) * 113 % 240, H * 0.66)
      ctx.fillStyle = glow
      ctx.fillRect(-170, -170, 340, 340)
      ctx.restore()
    }
  }

  private sights(ctx: CanvasRenderingContext2D, H: number, height: number, time: number) {
    const place = (art: string, at: number, x: number, size: number, depth: number, drift = 0, spin = 0) => {
      const y = H * 0.4 + (height - at) * H * 0.17 * depth
      if (y < -size || y > H + size) return
      const frame = this.atlas.frames[art]
      const left = drift ? wrap(x + time * drift, W + size * 2) - size : x
      drawFrame(ctx, this.atlas, art, left, y + Math.sin(time * 0.9 + at) * 5, { scale: size / Math.max(frame[2], frame[3]), tilt: spin ? time * spin : Math.sin(time * 0.7 + at) * 0.05, alpha: 0.94 })
    }
    for (const { art, at, x, size, depth, drift, spin } of SIGHTS) place(art, at, x, size, depth, drift, spin)
    const first = Math.max(0, Math.floor((height - 66) / 4.2) - 1)
    for (let i = first; i < first + 5; i++) {
      const art = DEEP[i % DEEP.length]
      place(art, 64 + i * 4.2, i % 2 ? 52 + i * 17 % 40 : 308 - i * 23 % 40, art === 'gas' || art === 'ring' || art === 'moon' ? 104 + i * 37 % 50 : 74, art === 'ufo' ? 1.2 : 0.75)
    }
  }

  /** A bank of mist sweeps past at each border and hides the join. */
  mist(ctx: CanvasRenderingContext2D, H: number, height: number, clock: number) {
    for (const [i, { from }] of SKIES.entries()) {
      // The whole bank passes within one jump, so it never settles over the bunny.
      const near = height - from + 0.5
      if (!i || Math.abs(near) > 0.6) continue
      const color = colorsAt(height)[3]
      const y = H * 0.5 + near * (H + 360) * 1.05
      for (let k = 0; k < 11; k++) {
        this.puff(ctx, color, k * 71 % (W + 60) - 30 + (this.still ? 0 : Math.sin(clock * 0.8 + k) * 7), y + (k * 53 % 130) - 65, 120, 62 + k % 3 * 16, 0.85)
      }
    }
  }
}
