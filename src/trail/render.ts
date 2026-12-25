import { drawFrame, drawStrip, type Atlas } from '../sprites.ts'
import { BOSS_TALL, HEIGHT, ROWS, TILE, levelOf, liftX, type Critter, type Gift, type Run } from './game.ts'

/** The atlas is drawn at three pixels to a game unit. */
const PX = 1 / 3
let art: { atlas: Atlas; hills: HTMLImageElement[]; foes: Atlas } | null = null
export function useArt(atlas: Atlas, hills: HTMLImageElement[], foes: Atlas): void {
  art = { atlas, hills, foes }
}

const foe = (ctx: CanvasRenderingContext2D, name: string, x: number, y: number, pose: { flip?: boolean; sy?: number; tilt?: number; alpha?: number; size?: number } = {}) => {
  if (art) drawFrame(ctx, art.foes, name, x, y, { ...pose, scale: PX * (pose.size ?? 1) })
}
const sprite = (ctx: CanvasRenderingContext2D, name: string, x: number, y: number, scale = 1, flip = false, tilt = 0) => {
  if (art) drawFrame(ctx, art.atlas, name, x, y, { scale: PX * scale, flip, tilt })
}

export const THEMES = [
  { name: 'Clover Meadow', sky: ['#62c4ff', '#d8f4ff'], far: '#a9dfa0', near: '#6cc46b', dirt: '#a8673d', dark: '#8a5030', top: '#52bf47', lip: '#8ee05f', night: false, snow: false },
  { name: 'Maple Woods', sky: ['#ff9a6e', '#ffe3ae'], far: '#d98377', near: '#a95468', dirt: '#7d4a3d', dark: '#643830', top: '#e8852f', lip: '#ffc04d', night: false, snow: false },
  { name: 'Frost Hills', sky: ['#8fb8ee', '#eef7ff'], far: '#cddcf3', near: '#9fb9e2', dirt: '#7385b0', dark: '#5d6d96', top: '#e8f3ff', lip: '#ffffff', night: false, snow: true },
  { name: 'Amber Dunes', sky: ['#ff8f5a', '#ffd9a0'], far: '#e3a06a', near: '#c97d4c', dirt: '#b06a3a', dark: '#94552e', top: '#f0b35a', lip: '#ffd98a', night: false, snow: false },
  { name: 'Moonlit Hollow', sky: ['#121945', '#45438f'], far: '#2e3473', near: '#222861', dirt: '#54447a', dark: '#40345f', top: '#3fbf9d', lip: '#8ff0c8', night: true, snow: false },
  { name: 'Crystal Cavern', sky: ['#1a0f33', '#4b2a6b'], far: '#3d2760', near: '#2e1d4a', dirt: '#5a3f78', dark: '#432e5c', top: '#b36bd6', lip: '#e7a8ff', night: true, snow: false },
]

export const themeOf = (level: number) => THEMES[(level - 1) % THEMES.length]!

export interface View {
  /** The visible part of the course, in world units. */
  camera: number
  width: number
  /** Includes any extra sky above the course. */
  height: number
}

const INK = '#2a1b3d'
const wrap = (value: number, size: number) => ((value % size) + size) % size

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, stroke = true, tilt = 0): void {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) ctx.stroke()
}

function shape(ctx: CanvasRenderingContext2D, points: number[], fill: string, stroke = true): void {
  ctx.beginPath()
  ctx.moveTo(points[0]!, points[1]!)
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) ctx.stroke()
}

/** Sky, clouds and two layers of scenery, each drifting at its own pace. */
export function drawSky(ctx: CanvasRenderingContext2D, view: View, level: number, clock: number): void {
  const theme = themeOf(level)
  const { width, height, camera } = view
  const top = HEIGHT - height
  const sky = ctx.createLinearGradient(0, top, 0, HEIGHT)
  sky.addColorStop(0, theme.sky[0]!)
  sky.addColorStop(1, theme.sky[1]!)
  ctx.fillStyle = sky
  ctx.fillRect(-20, top - 20, width + 40, height + 40)

  if (theme.night) {
    ctx.fillStyle = '#fff'
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(clock * 2 + i)
      ctx.fillRect(wrap(i * 83 - camera * 0.04, width), top + (i * 47) % (height - 130), 2, 2)
    }
    ctx.globalAlpha = 1
    blob(ctx, width - 60, top + 70, 26, 26, '#fdf3c0', false)
    blob(ctx, width - 50, top + 62, 22, 22, theme.sky[0]!, false)
  } else {
    blob(ctx, width - 58, top + 68, 34, 34, '#fff8', false)
    blob(ctx, width - 58, top + 68, 25, 25, '#fff3a6', false)
  }

  ctx.fillStyle = theme.night ? '#ffffff14' : '#ffffffd0'
  for (let i = 0; i < 5; i++) {
    const x = wrap(i * 190 - camera * 0.12 - clock * 4, width + 160) - 80
    const y = top + 36 + (i * 71) % Math.max(60, height * 0.38)
    ctx.beginPath()
    ctx.arc(x, y, 17, 0, Math.PI * 2)
    ctx.arc(x + 20, y - 10, 21, 0, Math.PI * 2)
    ctx.arc(x + 44, y, 16, 0, Math.PI * 2)
    ctx.roundRect(x - 16, y - 2, 76, 19, 9)
    ctx.fill()
  }

  const hills = art?.hills[(level - 1) % THEMES.length]
  if (hills) drawStrip(ctx, hills, camera * 0.3, HEIGHT - 26, 150, width + 4)
}

function drawGround(ctx: CanvasRenderingContext2D, run: Run, view: View): void {
  const level = levelOf(run)
  const theme = themeOf(run.level)
  const first = Math.max(0, Math.floor(view.camera / TILE) - 1)
  const last = Math.min(level.cols, first + Math.ceil(view.width / TILE) + 3)
  let col = first
  while (col < last) {
    const row = level.ground[col]!
    let end = col + 1
    while (end < last && level.ground[end] === row) end++
    if (row < ROWS) {
      const x = col * TILE
      const w = (end - col) * TILE
      const y = row * TILE
      const openLeft = col === 0 || (level.ground[col - 1] ?? ROWS) > row
      const openRight = (level.ground[end] ?? ROWS) > row
      ctx.fillStyle = theme.dirt
      ctx.fillRect(x, y, w + 0.6, HEIGHT - y + 40)
      ctx.fillStyle = theme.dark
      for (let c = col; c < end; c++) {
        for (let i = 0; i < 5; i++) {
          const sx = c * TILE + wrap(c * 37 + i * 19, 26) + 3
          const sy = y + 16 + wrap(c * 23 + i * 31, HEIGHT - y - 4)
          ctx.beginPath()
          ctx.ellipse(sx, sy, 4, 3, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.fillStyle = theme.top
      ctx.beginPath()
      ctx.roundRect(x - (openLeft ? 3 : 0), y, w + (openLeft ? 3 : 0) + (openRight ? 3 : 0.6), 12, [openLeft ? 7 : 0, openRight ? 7 : 0, openRight ? 7 : 0, openLeft ? 7 : 0])
      ctx.fill()
      for (let at = x + 8; at < x + w - 4; at += 16) {
        ctx.beginPath()
        ctx.arc(at, y + 11, 5, 0, Math.PI)
        ctx.fill()
      }
      ctx.fillStyle = theme.lip
      ctx.fillRect(x - (openLeft ? 1 : 0), y, w + (openLeft ? 1 : 0) + (openRight ? 1 : 0.6), 4)
    } else {
      // Darkness in the gap, so a pit never passes for scenery.
      const depth = ctx.createLinearGradient(0, HEIGHT - 80, 0, HEIGHT)
      depth.addColorStop(0, '#1a0f2b00')
      depth.addColorStop(1, '#1a0f2bd0')
      ctx.fillStyle = depth
      ctx.fillRect(col * TILE, HEIGHT - 80, (end - col) * TILE, 120)
    }
    col = end
  }
}

export function drawAcorn(ctx: CanvasRenderingContext2D, x: number, y: number, size = 1): void {
  sprite(ctx, 'acorn', x, y, size)
}

const GIFT_ART: Record<Gift, string> = { coin: 'acorn', shield: 'cap', star: 'star', heart: 'heart', gold: 'gold' }

function drawBlocks(ctx: CanvasRenderingContext2D, run: Run, clock: number, bumps: Map<number, number>): void {
  const level = levelOf(run)
  level.blocks.forEach((block, i) => {
    const x = block.col * TILE
    const since = clock - (bumps.get(i) ?? -9)
    const y = block.row * TILE - (since < 0.18 ? Math.sin(since / 0.18 * Math.PI) * 7 : 0)
    const spent = run.used.includes(i)
    // A prize pops out of the block it came from.
    if (block.gift && spent && since < 0.7) {
      ctx.globalAlpha = Math.min(1, (0.7 - since) * 4)
      const rise = y - 12 - Math.min(1, since * 3) * 18
      if (block.gift === 'gold') foe(ctx, 'gold', x + TILE / 2, rise)
      else sprite(ctx, GIFT_ART[block.gift], x + TILE / 2, rise)
      ctx.globalAlpha = 1
    }
    sprite(ctx, block.gift ? (spent ? 'spent' : 'prize') : 'brick', x, y)
  })
}

function drawFittings(ctx: CanvasRenderingContext2D, run: Run, clock: number): void {
  const level = levelOf(run)
  ctx.lineWidth = 2
  ctx.strokeStyle = INK
  for (const ledge of level.ledges) plank(ctx, ledge.col * TILE, ledge.row * TILE - 3, ledge.width * TILE)
  for (const lift of level.lifts) {
    const x = liftX(lift, run.clock)
    ctx.fillStyle = '#7b86b8'
    ctx.beginPath()
    ctx.roundRect(x, lift.y, lift.width, 15, 6)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffd23f'
    for (let i = 8; i < lift.width - 8; i += 18) shape(ctx, [x + i, lift.y + 4, x + i + 7, lift.y + 7.5, x + i, lift.y + 11], '#ffd23f', false)
  }
  for (const col of level.spikes) sprite(ctx, 'spikes', col * TILE, level.ground[col]! * TILE + 2)
  for (const col of level.springs) {
    // The cap squashes as the fox bounces off it.
    const near = Math.abs(run.x - (col + 0.5) * TILE) < TILE && run.vy < -500
    if (art) drawFrame(ctx, art.atlas, 'spring', col * TILE + TILE / 2, level.ground[col]! * TILE + 1, { scale: PX, sy: near ? 0.8 : 1 })
  }

  // The halfway lantern and the finishing flag.
  const post = (col: number) => (level.ground[Math.min(level.cols - 1, Math.floor(col / TILE))] ?? 10) * TILE
  const check = level.checkpoint
  if (check) {
    const y = post(check)
    if (run.check) {
      const glow = ctx.createRadialGradient(check - 12, y - 34, 0, check - 12, y - 34, 30)
      glow.addColorStop(0, '#ffe36a88')
      glow.addColorStop(1, '#ffe36a00')
      ctx.fillStyle = glow
      ctx.fillRect(check - 42, y - 64, 60, 60)
    } else ctx.filter = 'grayscale(0.9) brightness(0.8)'
    sprite(ctx, 'lantern', check, y + 1)
    ctx.filter = 'none'
  }
  const y = post(level.goal)
  const raised = run.clear > 0 ? Math.min(1, (1.7 - run.clear) * 2) : 0
  if (art) drawFrame(ctx, art.atlas, 'flag', level.goal, y + 1, { scale: PX, sy: 1 + raised * 0.08 * Math.sin(clock * 12), tilt: Math.sin(clock * 3) * 0.02 })
}

function plank(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  const frames = art?.atlas.frames
  if (!art || !frames) return
  const [lx, ly, lw, lh] = frames['ledge-l']!
  const [mx, my, mw, mh] = frames['ledge-m']!
  const [rx, ry, rw, rh] = frames['ledge-r']!
  const cap = lw * PX
  const image = art.atlas.image
  ctx.drawImage(image, lx, ly, lw, lh, x, y, cap, lh * PX)
  ctx.drawImage(image, mx, my, mw, mh, x + cap - 0.3, y, width - cap * 2 + 0.6, mh * PX)
  ctx.drawImage(image, rx, ry, rw, rh, x + width - rw * PX, y, rw * PX, rh * PX)
}

function drawCritter(ctx: CanvasRenderingContext2D, kind: Critter['kind'], x: number, y: number, dir: number, clock: number, airborne: boolean): void {
  // Critters are drawn facing left.
  const flip = dir > 0
  if (kind === 'hog') sprite(ctx, `hog${Math.floor(clock * 7) % 2}`, x, y + 1, 1, flip)
  else if (kind === 'bee') sprite(ctx, `bee${Math.floor(clock * 18) % 2}`, x, y, 1, flip)
  else if (kind === 'crow') foe(ctx, `crow${Math.floor(clock * 7) % 2}`, x, y, { flip })
  else foe(ctx, airborne ? 'frog1' : 'frog0', x, y + 2, { flip, sy: airborne ? 1 : 1 + Math.sin(clock * 6) * 0.03 })
}

function drawBoss(ctx: CanvasRenderingContext2D, run: Run, clock: number, reduce: boolean): void {
  const level = levelOf(run)
  const boss = run.boss
  if (!level.arena || !boss) return
  const ground = level.arena.y
  // Brambles bar the way until the Badger King is beaten.
  if (boss.state !== 'gone') {
    const x = level.arena.to + 8
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    for (let i = 0; i < 7; i++) {
      const y = ground - 12 - i * 19
      blob(ctx, x + (i % 2 ? 6 : -4), y, 15, 13, i % 2 ? '#3f7d45' : '#2f6338')
      for (const side of [-1, 1]) shape(ctx, [x + side * 11, y - 4, x + side * 23, y - 9, x + side * 13, y + 3], '#c9a26b')
    }
  }
  if (boss.state === 'gone') return
  const name = boss.state === 'rear' ? 'boss1' : boss.state === 'dizzy' || boss.state === 'hurt' ? 'boss2' : 'boss0'
  const pace = boss.state === 'charge' ? 22 : boss.state === 'walk' ? 9 : 0
  const bob = reduce || !pace ? 0 : Math.abs(Math.sin(clock * pace)) * 3
  const shake = !reduce && boss.state === 'rear' ? Math.sin(clock * 40) * 1.5 : 0
  const blink = boss.state === 'hurt' && !reduce && Math.floor(clock * 14) % 2 === 0
  foe(ctx, name, boss.x + shake, ground + 2 - bob, { flip: boss.dir > 0, alpha: blink ? 0.45 : 1, tilt: boss.state === 'charge' ? -0.06 : 0 })
  const max = 3 + Math.min(2, Math.floor(run.level / 12))
  ctx.lineWidth = 1.5
  ctx.strokeStyle = INK
  for (let i = 0; i < max; i++) blob(ctx, boss.x - (max - 1) * 7 + i * 14, ground - BOSS_TALL - 34, 5, 5, i < boss.hp ? '#ff5a68' : '#ffffff55')
}

function drawGolds(ctx: CanvasRenderingContext2D, run: Run, view: View, clock: number, reduce: boolean): void {
  levelOf(run).golds.forEach((gold, i) => {
    if (gold.block !== undefined || run.golds.includes(i) || gold.x < view.camera - 30 || gold.x > view.camera + view.width + 30) return
    const y = gold.y + (reduce ? 0 : Math.sin(clock * 3 + i * 2) * 2)
    const glow = ctx.createRadialGradient(gold.x, y, 0, gold.x, y, 22)
    glow.addColorStop(0, '#fff3a6aa')
    glow.addColorStop(1, '#fff3a600')
    ctx.fillStyle = glow
    ctx.fillRect(gold.x - 22, y - 22, 44, 44)
    foe(ctx, 'gold', gold.x, y)
  })
}

export interface FoxPose {
  facing: number
  running: boolean
  airborne: boolean
  rising: boolean
  clock: number
  cap?: boolean
  hurt?: boolean
  cheer?: boolean
  /** Positive just after landing (squashed), negative while springing up (stretched). */
  squash?: number
}

const STRIDE = ['run0', 'run1', 'run2', 'run1']

/** Where the crown of the fox's head sits in each pose (facing right, relative to feet). */
const CAP_FIT: Record<string, [x: number, y: number, tilt: number]> = {
  idle: [5, -33, 0.04],
  run0: [6, -31.5, 0.08],
  run1: [5.5, -31, 0.06],
  run2: [5.5, -33, 0.05],
  jump: [6.5, -36.5, -0.15],
  fall: [5.5, -30.5, 0.14],
  cheer: [3, -40, -0.05],
  hurt: [4, -33.5, -0.08],
}

/** A snug acorn cap drawn in the fox's own transform space so it moves, tilts and flips with the head. */
function drawAcornCap(ctx: CanvasRenderingContext2D, hx: number, hy: number, tilt: number): void {
  ctx.save()
  ctx.translate(hx, hy)
  ctx.rotate(tilt)
  // Little twig stem on top.
  ctx.strokeStyle = '#3a1f14'
  ctx.lineWidth = 3.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -8)
  ctx.quadraticCurveTo(1, -12, 3.5, -13.5)
  ctx.stroke()
  ctx.strokeStyle = '#8b5732'
  ctx.lineWidth = 1.6
  ctx.stroke()
  // Dome of the acorn cap.
  const dome = ctx.createLinearGradient(0, -9, 0, 2)
  dome.addColorStop(0, '#c8874b')
  dome.addColorStop(0.55, '#9d5f2f')
  dome.addColorStop(1, '#6f3e1d')
  ctx.fillStyle = dome
  ctx.strokeStyle = '#3a1f14'
  ctx.lineWidth = 2.1
  ctx.beginPath()
  ctx.moveTo(-10.5, 1.5)
  ctx.bezierCurveTo(-10.5, -9, 10.5, -9, 10.5, 1.5)
  ctx.quadraticCurveTo(0, -0.5, -10.5, 1.5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // Subtle crosshatch texture on the dome.
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = '#3a1f1455'
  ctx.lineWidth = 1
  for (let i = -9; i <= 9; i += 4.5) {
    ctx.beginPath()
    ctx.moveTo(i - 4, -9)
    ctx.lineTo(i + 4, 2)
    ctx.moveTo(i + 4, -9)
    ctx.lineTo(i - 4, 2)
    ctx.stroke()
  }
  ctx.restore()
  // Snug curved rim hugging the brow.
  ctx.fillStyle = '#b4743b'
  ctx.strokeStyle = '#3a1f14'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.ellipse(0, 1.5, 11.2, 2.7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** The fox, standing on (x, y). */
export function drawFox(ctx: CanvasRenderingContext2D, x: number, y: number, pose: FoxPose): void {
  const { facing, running, airborne, rising, clock } = pose
  const name = pose.hurt ? 'hurt' : pose.cheer ? 'cheer' : airborne ? (rising ? 'jump' : 'fall')
    : running ? STRIDE[Math.floor(clock * 12) % 4]! : 'idle'
  const breathe = name === 'idle' ? 1 + Math.sin(clock * 3) * 0.015 : 1
  const squash = pose.squash ?? 0
  const sx = 1 + squash * 0.7
  const sy = breathe - squash
  const tilt = running && !airborne ? 0.05 : 0
  if (art) drawFrame(ctx, art.atlas, name, x, y, { scale: PX, flip: facing < 0, sx, sy, tilt })
  if (pose.cap) {
    const [hx, hy, capTilt] = CAP_FIT[name] ?? CAP_FIT.idle!
    ctx.save()
    ctx.translate(x, y)
    if (facing < 0) ctx.scale(-1, 1)
    if (tilt) ctx.rotate(tilt)
    ctx.scale(sx, sy)
    drawAcornCap(ctx, hx, hy, capTilt)
    ctx.restore()
  }
}

export function drawWorld(ctx: CanvasRenderingContext2D, run: Run, view: View, clock: number, reduce: boolean, bumps: Map<number, number>, squash = 0): void {
  const level = levelOf(run)
  drawGround(ctx, run, view)
  drawFittings(ctx, run, clock)
  drawBlocks(ctx, run, clock, bumps)
  drawGolds(ctx, run, view, clock, reduce)

  level.coins.forEach((coin, i) => {
    if (run.taken.includes(i) || coin.x < view.camera - 20 || coin.x > view.camera + view.width + 20) return
    drawAcorn(ctx, coin.x, coin.y + (reduce ? 0 : Math.sin(clock * 4 + coin.x / 30) * 2.5))
  })
  level.critters.forEach((critter, i) => {
    const one = run.foes[i]!
    if (one.gone || one.x < view.camera - 40 || one.x > view.camera + view.width + 40) return
    drawCritter(ctx, critter.kind, one.x, one.y, critter.kind === 'bee' ? (run.x > one.x ? 1 : -1) : one.dir, clock + i, one.y < critter.y)
  })
  drawBoss(ctx, run, clock, reduce)

  if (run.star > 0) {
    const hue = reduce ? 45 : (clock * 300) % 360
    ctx.strokeStyle = `hsl(${hue} 100% 65% / ${run.star < 2 && Math.sin(clock * 18) < 0 ? 0.2 : 0.9})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(run.x, run.y - 20, 29, 0, Math.PI * 2)
    ctx.stroke()
  }
  // Blink during the safe moment after a knock.
  if (run.safe <= 0 || reduce || run.over || Math.floor(clock * 14) % 2) {
    // The fox's tail and nose extend beyond its collision box. Hide them
    // behind the dirt on either side as the fox drops into a pit.
    const center = Math.floor(run.x / TILE)
    const falling = !run.grounded && level.ground[center] === ROWS
    if (falling) {
      ctx.save()
      ctx.beginPath()
      for (let col = center - 2; col <= center + 2; col++) {
        ctx.rect(col * TILE, -HEIGHT, TILE, HEIGHT + (level.ground[col] ?? ROWS) * TILE)
      }
      ctx.clip()
    }
    drawFox(ctx, run.x, run.y, {
      facing: run.facing, running: Math.abs(run.vx) > 20, airborne: !run.grounded && !run.clear, rising: run.vy < 0, clock, cap: run.shield,
      hurt: run.safe > 1.25 && !run.clear, cheer: run.clear > 0, squash: reduce ? 0 : squash,
    })
    if (falling) ctx.restore()
  }

  if (themeOf(run.level).snow && !reduce) {
    ctx.fillStyle = '#ffffffd0'
    for (let i = 0; i < 46; i++) {
      const x = view.camera + wrap(i * 79 - view.camera + Math.sin(clock + i) * 16, view.width)
      const y = HEIGHT - view.height + wrap(i * 53 + clock * (26 + i % 4 * 9), view.height)
      ctx.beginPath()
      ctx.arc(x, y, 1.5 + i % 3 * 0.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
