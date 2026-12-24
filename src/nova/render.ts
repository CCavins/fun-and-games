import { drawFrame, drawStrip, type Atlas } from '../sprites.ts'
import { DOT_R, H, SHOT_R, W, drones, type Drop, type Foe, type Run } from './game.ts'

/** The atlas is drawn at three pixels to a game unit. */
const PX = 1 / 3
let art: { atlas: Atlas; skies: HTMLImageElement[] } | null = null
export function useArt(atlas: Atlas, skies: HTMLImageElement[]): void {
  art = { atlas, skies }
}

export const SKIES = [
  { name: 'Violet Nebula', top: '#140f3d', low: '#3b1f66', glow: '#b15cff55', planet: '#ff9d6b', rock: '#2a1c55' },
  { name: 'Teal Drift', top: '#06263a', low: '#0d4f5c', glow: '#3fe0c955', planet: '#ffd56a', rock: '#0c3444' },
  { name: 'Ember Belt', top: '#2a0d22', low: '#6b2230', glow: '#ff6a3d55', planet: '#7fc4ff', rock: '#3d1526' },
  { name: 'Deep Field', top: '#05071c', low: '#161d4a', glow: '#5c8dff44', planet: '#c99bff', rock: '#10163a' },
]

export const skyOf = (stage: number) => SKIES[(stage - 1) % SKIES.length]!

export const CAPSULES: Record<Drop['kind'], { label: string; color: string; letter: string }> = {
  power: { label: 'Firepower up!', color: '#ff6b6b', letter: 'P' },
  drone: { label: 'Wingman!', color: '#4fd8ff', letter: 'W' },
  shield: { label: 'Shield!', color: '#6df08a', letter: 'S' },
  bomb: { label: 'Bomb +1', color: '#ffc53a', letter: 'B' },
  heart: { label: 'Heart!', color: '#ff8fc2', letter: '♥' },
}

const wrap = (value: number, size: number) => ((value % size) + size) % size

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, stroke = true): void {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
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

export function drawSpace(ctx: CanvasRenderingContext2D, stage: number, clock: number, width = W, height = H): void {
  const sky = skyOf(stage)
  ctx.fillStyle = sky.top
  ctx.fillRect(-20, -20, width + 40, height + 40)
  const image = art?.skies[(stage - 1) % SKIES.length]
  if (image) drawStrip(ctx, image, clock * 9, height + 20, height + 40, width + 20)

  for (const [count, speed, size, alpha] of [[46, 16, 1.1, 0.35], [30, 38, 1.6, 0.5], [14, 64, 2.2, 0.65]] as const) {
    ctx.globalAlpha = alpha
    ctx.fillStyle = '#fff'
    for (let i = 0; i < count; i++) {
      const x = wrap(i * 97 + i * i * 13 - clock * speed, width + 20) - 10
      ctx.fillRect(x, (i * 61 + i * i * 7) % height, size, size)
    }
  }
  ctx.globalAlpha = 1

  ctx.lineWidth = 2
  const px = wrap(280 - clock * 5, width + 240) - 120
  disc(ctx, px, height * 0.2, 34, sky.planet, false)
  disc(ctx, px + 10, height * 0.2 - 6, 30, '#00000022', false)
  ctx.strokeStyle = '#ffffff77'
  ctx.beginPath()
  ctx.ellipse(px, height * 0.2, 54, 12, -0.35, -0.25, Math.PI + 0.25)
  ctx.stroke()

  // A ridge of rock sliding past along the bottom sells the sideways flight.
  ctx.fillStyle = sky.rock
  ctx.beginPath()
  ctx.moveTo(-20, height + 20)
  for (let x = -20; x <= width + 20; x += 20) {
    const at = Math.floor((x + clock * 58) / 20)
    ctx.lineTo(x - wrap(clock * 58, 20), height - 14 - wrap(at * 29, 23) - Math.abs(Math.sin(at / 6)) * 20)
  }
  ctx.lineTo(width + 20, height + 20)
  ctx.fill()
}

export function drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, lean = 0): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(lean)
  const flame = 12 + Math.sin(clock * 50) * 4
  shape(ctx, [-19, -5, -21 - flame, 0, -19, 5], '#ff9a2e', false)
  shape(ctx, [-19, -3, -19 - flame * 0.55, 0, -19, 3], '#fff1a8', false)
  if (art) drawFrame(ctx, art.atlas, 'ship', 0, 0, { scale: PX })
  ctx.restore()
}

export function drawFoe(ctx: CanvasRenderingContext2D, foe: Foe, clock: number): void {
  if (!art) return
  let name: string = foe.kind
  let tilt = 0
  let size = 1
  if (foe.kind === 'rock' || foe.kind === 'pebble') {
    name = foe.kind + (foe.id % 2)
    tilt = clock * (foe.kind === 'rock' ? 0.7 : 1.6) + foe.id
  } else if (foe.kind === 'boss') size = 1 + Math.sin(clock * 5) * 0.02
  else if (foe.kind === 'charger') {
    ctx.save()
    ctx.translate(foe.x, foe.y)
    shape(ctx, [15, -4, 28 + Math.sin(clock * 40) * 3, 0, 15, 4], '#ffe36a', false)
    ctx.restore()
  }
  drawFrame(ctx, art.atlas, name, foe.x, foe.y, { scale: PX, tilt, sx: size, sy: size })
}

export function drawCapsule(ctx: CanvasRenderingContext2D, drop: Drop, clock: number): void {
  const pulse = 1 + Math.sin(clock * 8) * 0.07
  disc(ctx, drop.x, drop.y, 19 * pulse, `${CAPSULES[drop.kind].color}44`, false)
  if (art) drawFrame(ctx, art.atlas, drop.kind === 'drone' ? 'drone-cap' : drop.kind, drop.x, drop.y, { scale: PX * pulse })
}

export function drawWorld(ctx: CanvasRenderingContext2D, run: Run, clock: number, reduce: boolean, lean: number): void {
  ctx.fillStyle = '#fff6a8'
  for (const bolt of run.bolts) {
    ctx.beginPath()
    ctx.roundRect(bolt.x - 9, bolt.y - 2.2, 16, 4.4, 2.2)
    ctx.fill()
  }
  for (const foe of run.foes) {
    if (foe.age < 0 || foe.x > W + 60) continue
    drawFoe(ctx, foe, clock)
    if (foe.kind === 'gunship' && foe.hp < foe.max) {
      ctx.fillStyle = '#17112ecc'
      ctx.fillRect(foe.x - 24, foe.y - 38, 48, 6)
      ctx.fillStyle = '#ff6a5c'
      ctx.fillRect(foe.x - 23, foe.y - 37, 46 * foe.hp / foe.max, 4)
    }
  }
  for (const drop of run.drops) drawCapsule(ctx, drop, reduce ? 0 : clock)

  for (const drone of drones(run)) {
    if (art) drawFrame(ctx, art.atlas, 'drone', drone.x, drone.y + (reduce ? 0 : Math.sin(clock * 6 + drone.y) * 2), { scale: PX })
  }
  // Blink during the safe moment after a hit.
  if (!run.over && (run.safe <= 0 || reduce || Math.floor(clock * 14) % 2)) drawShip(ctx, run.x, run.y, clock, lean)
  if (run.shield) {
    ctx.strokeStyle = '#a8ffc4'
    ctx.fillStyle = '#6df08a2e'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(run.x + 2, run.y, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  // The dot at the heart of the ship is all that enemy fire can touch.
  if (!run.over) {
    disc(ctx, run.x, run.y, DOT_R + 2.5, '#17112e', false)
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#fff'
    disc(ctx, run.x, run.y, DOT_R, '#3ff0ff')
  }

  // Enemy fire goes on top so it is never hidden.
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff'
  for (const shot of run.shots) disc(ctx, shot.x, shot.y, SHOT_R, '#ff3d7f')
}
