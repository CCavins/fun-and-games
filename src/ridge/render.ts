import { drawStrip } from '../sprites.ts'
import { drawCactus, drawProp, drawTruck, drawWreck } from './art.ts'
import { LAND, landOf, road, slope, TIRE, type Run } from './game.ts'

type Ink = CanvasRenderingContext2D
export interface View { width: number; height: number; base: number; camera: number }

interface Land {
  sky: [string, string, string, string]
  sun: [string, string, string]
  cloud: string
  far: string
  near: string
  cactus: boolean
  soil: string
  bands: [string, string, string, string]
  pebble: string
}

/** In the order the drive passes through them. */
const LOOKS: Land[] = [
  { sky: ['#656acb', '#fc8e86', '#ffcc78', '#ffed9a'], sun: ['#ffe58340', '#ffe58360', '#fff3b7'], cloud: '#fff1cd66', far: '#a95b46', near: '#27162e', cactus: true, soil: '#542d46', bands: ['#753643', '#b55438', '#f28b3b', '#ffdb81'], pebble: '#321e39aa' },
  { sky: ['#40559f', '#7f9fe0', '#c4dbff', '#ffe9dd'], sun: ['#ffffff30', '#ffffff50', '#fffdf2'], cloud: '#ffffff80', far: '#3a3b2f', near: '#1a2341', cactus: false, soil: '#34425f', bands: ['#506592', '#86a0c9', '#d4e8ff', '#ffffff'], pebble: '#232d4aaa' },
  { sky: ['#1f6f86', '#62bfa6', '#c8e6a4', '#fff0bd'], sun: ['#fff8c040', '#fff8c060', '#fffbe0'], cloud: '#f2ffe766', far: '#46554a', near: '#19140a', cactus: false, soil: '#33231a', bands: ['#4a331f', '#6e4c29', '#3f8a37', '#a9dd62'], pebble: '#1e140caa' },
]

export interface Backdrop { far: HTMLImageElement; near: HTMLImageElement }
let scenery: Backdrop[] = []
export function useScenery(backdrops: Backdrop[]): void {
  scenery = backdrops
}

function disc(ctx: Ink, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

export function drawSky(ctx: Ink, { width, height, base, camera }: View, index: number) {
  const land = LOOKS[index]!
  const sky = ctx.createLinearGradient(0, 0, 0, base)
  land.sky.forEach((color, i) => sky.addColorStop([0, 0.36, 0.7, 1][i]!, color))
  ctx.fillStyle = sky
  ctx.fillRect(-16, -16, width + 32, height + 32)
  const sx = width * 0.74, sy = base * 0.49
  const radius = Math.min(70, height * 0.115)
  disc(ctx, sx, sy, radius * 1.4, land.sun[0])
  disc(ctx, sx, sy, radius * 1.16, land.sun[1])
  disc(ctx, sx, sy, radius, land.sun[2])
  for (let i = 0; i < 16; i++) {
    const x = ((i * 157 - camera * 0.07) % (width + 240) + width + 240) % (width + 240) - 150
    const y = (i * 103 + 45) % (base * 0.74)
    ctx.fillStyle = land.cloud
    ctx.beginPath()
    ctx.roundRect(x, y, 47 + i % 5 * 21, 4 + i % 3 * 2, 6)
    ctx.roundRect(x + 20, y - 5, 24 + i % 4 * 11, 10, 5)
    ctx.fill()
  }
  const art = scenery[index]
  if (!art) return
  // A far skyline, then a darker ridge, each drifting slower than the track.
  const far = Math.min(base * 0.5, 230)
  drawStrip(ctx, art.far, camera * 0.13, base - 30, far, width + 16)
  ctx.fillStyle = land.far
  ctx.fillRect(-16, base - 31, width + 32, height)
  const near = Math.min(base * 0.3, 120)
  drawStrip(ctx, art.near, camera * 0.29, base + 8, near, width + 16)
  ctx.fillStyle = land.near
  ctx.fillRect(-16, base + 7, width + 32, height)
  if (!land.cactus) return
  const shift = camera * 0.5
  for (let i = Math.floor(shift / 260) - 1; i * 260 - shift < width + 40; i++) {
    if (Math.sin(i * 7.3) < -0.2) continue
    drawCactus(ctx, i * 260 - shift + 40 + Math.sin(i * 3.1) * 60, base - 6, 0.8 + Math.sin(i * 5.7) * 0.25, Math.sin(i * 2.3) > 0)
  }
}

function drawTrack(ctx: Ink, view: View, from: number, to: number, land: Land) {
  const start = Math.floor(from / 8) * 8
  const end = Math.ceil(to / 8) * 8
  if (end <= start) return
  ctx.beginPath()
  for (let x = start; x <= end; x += 8) ctx.lineTo(x, -road(x))
  ctx.lineTo(end, view.height)
  ctx.lineTo(start, view.height)
  ctx.closePath()
  ctx.fillStyle = land.soil
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.beginPath()
  for (let x = start - 40; x <= end + 40; x += 8) ctx.lineTo(x, -road(x))
  for (const [i, size] of [68, 36, 15, 5].entries()) {
    ctx.lineWidth = size
    ctx.strokeStyle = land.bands[i]!
    ctx.stroke()
  }
  for (let x = start; x < end; x += 8) {
    const y = -road(x) + 10 + Math.abs(Math.sin(x * 5)) * 56
    disc(ctx, x, y, 1.8 + Math.sin(x), land.pebble)
    disc(ctx, x + 4, y + 32, 3, land.bands[0])
  }
  ctx.restore()
}

export function drawRamp(ctx: Ink) {
  ctx.fillStyle = '#31233f'
  ctx.beginPath()
  ctx.moveTo(-66, 5)
  ctx.lineTo(0, -23)
  ctx.lineTo(0, 7)
  ctx.closePath()
  ctx.fill()
  ctx.rotate(-0.4)
  ctx.fillStyle = '#ffbf34'
  ctx.fillRect(-59, -22, 68, 6)
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = '#33243c'
    ctx.fillRect(i * 11 - 54, -22, 4, 6)
  }
}

function drawMud(ctx: Ink) {
  ctx.fillStyle = '#3a2416'
  ctx.beginPath()
  ctx.ellipse(0, 3, 56, 9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#5c3b22'
  for (const [x, y, r] of [[-30, -1, 7], [-6, 1, 10], [22, -1, 8], [40, 3, 5]]) {
    ctx.beginPath()
    ctx.ellipse(x!, y!, r!, r! * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function signpost(ctx: Ink, x: number, name: string) {
  ctx.save()
  ctx.translate(x, -road(x))
  ctx.fillStyle = '#5b3a24'
  ctx.fillRect(-3, -70, 6, 72)
  ctx.font = '800 13px "Outfit Variable", system-ui, sans-serif'
  const width = ctx.measureText(name).width + 18
  ctx.fillStyle = '#ffd98a'
  ctx.beginPath()
  ctx.roundRect(-width / 2, -94, width, 26, 6)
  ctx.fill()
  ctx.fillStyle = '#3c2415'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, 0, -80)
  ctx.restore()
}

export interface Scene {
  reduce: boolean
  squash: number
  /** Seconds since the truck was wrecked for good, or zero. */
  wreck: number
  names: string[]
}

/** Leaves world coordinates active for the game's particles and score popups. */
export function drawWorld(ctx: Ink, run: Run, view: View, scene: Scene) {
  const block = LAND * 10
  const index = landOf(run.x)
  // The sky of the last land fades into the next just after the boundary.
  const into = run.x % block
  const fading = run.x > block && into < 700 && !scene.reduce
  drawSky(ctx, view, fading ? (index + LOOKS.length - 1) % LOOKS.length : index)
  if (fading) {
    ctx.globalAlpha = into / 700
    drawSky(ctx, view, index)
    ctx.globalAlpha = 1
  }
  ctx.translate(-view.camera, view.base)
  const from = view.camera - 20
  const to = view.camera + view.width + 56
  for (let n = Math.floor(Math.max(0, from) / block); n * block < to; n++) {
    drawTrack(ctx, view, n ? Math.max(from, n * block) : from, Math.min(to, (n + 1) * block), LOOKS[landOf(n * block)]!)
    if (n && n * block > from - 60) signpost(ctx, n * block, scene.names[landOf(n * block)]!)
  }
  for (const prop of run.props) {
    if (prop.x > view.camera + view.width + 70) continue
    ctx.save()
    ctx.translate(prop.x, -road(prop.x) - prop.height)
    if (!prop.height) ctx.rotate(slope(prop.x))
    if (prop.kind === 'ramp') drawRamp(ctx)
    else if (prop.kind === 'kicker') {
      ctx.translate(0, 3)
      ctx.scale(1.45, 1.6)
      drawRamp(ctx)
    } else if (prop.kind === 'mega') {
      ctx.translate(0, 4)
      ctx.scale(2, 2.1)
      drawRamp(ctx)
    } else if (prop.kind === 'mud') drawMud(ctx)
    else drawProp(ctx, prop.kind, 0, 0, Math.floor(prop.x))
    ctx.restore()
  }
  ctx.save()
  ctx.translate(run.x, -road(run.x))
  ctx.rotate(slope(run.x))
  ctx.fillStyle = '#25153570'
  ctx.beginPath()
  ctx.ellipse(0, 2, 40, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  if (scene.wreck) {
    drawWreck(ctx, run.x, -run.y, run.angle, scene.reduce ? 1 : scene.wreck, run.rig.truck, TIRE - road(run.x))
    return
  }
  if (run.safe && !scene.reduce && Math.floor(run.safe * 8) % 2) ctx.globalAlpha = 0.55
  drawTruck(ctx, run.x, -run.y, run.angle, run.x / TIRE, run.boost > 0, scene.squash, run.rig.truck)
  ctx.globalAlpha = 1
}
